import base64
import hashlib
import hmac
import json
import os
import re
import time
from datetime import date, datetime
from decimal import Decimal
from typing import Annotated, Literal

from fastapi import Depends, FastAPI, Header, HTTPException, Query, Response
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, ConfigDict, Field, with_config
from sqlalchemy import func, or_, select, text, update
from sqlalchemy.orm import Session
from typing_extensions import TypedDict

from .finance import money, profit_summary, target_price, weighted_average_cost
from .assistant import ask_openai
from . import ledger
from .account_reports import create_account_reports_router
from .vouchers import VoucherCreate, create_voucher
from .models import Base, Contact, InventoryMovement, Product, Purchase, Sale, SessionLocal, Tenant, User, engine
from .settings import SECRET_KEY, TOKEN_TTL_SECONDS
from .platform_admin import PLATFORM_ROLE

class DecimalJSONResponse(Response):
    media_type = "application/json"

    def render(self, content) -> bytes:
        def convert(value):
            if isinstance(value, Decimal):
                return format(value, "f")
            if isinstance(value, (datetime, date)):
                return value.isoformat()
            if isinstance(value, dict):
                return {key: convert(item) for key, item in value.items()}
            if isinstance(value, (list, tuple)):
                return [convert(item) for item in value]
            return value

        return json.dumps(convert(content), ensure_ascii=False, separators=(",", ":")).encode("utf-8")


def money_response(content):
    return DecimalJSONResponse(content=content)


def created_money_response(content):
    return DecimalJSONResponse(content=content, status_code=201)


app = FastAPI(title="MarginOS API", version="0.1.0", description="API مدیریت سود، موجودی و فروش",
              default_response_class=DecimalJSONResponse)
app.add_middleware(CORSMiddleware, allow_origins=os.getenv("CORS_ORIGINS", "http://localhost:5173").split(","),
                   allow_credentials=True, allow_methods=["*"], allow_headers=["*"])


def db_session():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def hash_password(password: str) -> str:
    salt = os.urandom(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, 310_000)
    return base64.urlsafe_b64encode(salt + digest).decode()


def verify_password(password: str, encoded: str) -> bool:
    try:
        raw = base64.urlsafe_b64decode(encoded.encode())
        return hmac.compare_digest(raw[16:], hashlib.pbkdf2_hmac("sha256", password.encode(), raw[:16], 310_000))
    except (ValueError, TypeError):
        return False


def _credential_version(user: User) -> str:
    # A new password gets a new random salt. Never include the verifier in a token.
    return base64.urlsafe_b64encode(base64.urlsafe_b64decode(user.password_hash)[:16]).decode()


def issue_token(user: User) -> str:
    payload = base64.urlsafe_b64encode(json.dumps({"sub": user.id, "tenant": user.tenant_id,
        "version": _credential_version(user), "exp": int(time.time()) + TOKEN_TTL_SECONDS}, separators=(",", ":")).encode()).decode().rstrip("=")
    signature = hmac.new(SECRET_KEY.encode(), payload.encode(), hashlib.sha256).digest()
    return payload + "." + base64.urlsafe_b64encode(signature).decode().rstrip("=")


def authenticated_user(authorization: Annotated[str | None, Header()] = None,
                       db: Session = Depends(db_session)) -> User:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401, "برای ادامه وارد حساب شوید")
    try:
        payload, signature = authorization[7:].split(".", 1)
        expected = base64.urlsafe_b64encode(hmac.new(SECRET_KEY.encode(), payload.encode(), hashlib.sha256).digest()).decode().rstrip("=")
        if not hmac.compare_digest(signature, expected):
            raise ValueError
        data = json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4)))
        if data["exp"] < time.time():
            raise ValueError
        user = db.get(User, int(data["sub"]))
        if user is None or user.tenant_id != int(data["tenant"]) or data.get('version') != _credential_version(user):
            raise ValueError
        return user
    except (ValueError, KeyError, TypeError, json.JSONDecodeError):
        raise HTTPException(401, "نشست نامعتبر یا منقضی شده است")


CurrentUser = Annotated[User, Depends(authenticated_user)]
Database = Annotated[Session, Depends(db_session)]
app.include_router(create_account_reports_router(authenticated_user, db_session))


class RegisterInput(BaseModel):
    business_name: str = Field(min_length=2, max_length=160)
    email: str = Field(min_length=5, max_length=255)
    password: str = Field(min_length=10, max_length=128)


class LoginInput(BaseModel):
    email: str
    password: str


Amount = Annotated[Decimal, Field(ge=0, max_digits=18, decimal_places=2)]
StockQuantity = Annotated[Decimal, Field(ge=0, max_digits=18, decimal_places=3)]
TransactionQuantity = Annotated[StockQuantity, Field(gt=0)]
ProductName = Annotated[str, Field(min_length=1, max_length=180)]


class ProductInput(BaseModel):
    sku: str = ""
    name: ProductName
    category: str = "عمومی"
    unit: str = "عدد"
    quantity: StockQuantity = Decimal("0")
    min_quantity: StockQuantity = Decimal("0")
    cost: Amount = Decimal("0")
    replacement_cost: Amount | None = None
    sale_price: Amount = Decimal("0")


@with_config(ConfigDict(extra="forbid"))
class ProductPatch(TypedDict, total=False):
    sku: str
    name: ProductName
    category: str
    unit: str
    min_quantity: StockQuantity
    cost: Amount
    replacement_cost: Amount | None
    sale_price: Amount


class PaymentTerms(BaseModel):
    payment_method: Literal['cash', 'credit'] = 'cash'
    contact_id: int | None = Field(default=None, gt=0)


class SaleInput(PaymentTerms):
    product_id: int
    quantity: TransactionQuantity
    sale_price: Amount
    discount: Amount = Decimal("0")


class PurchaseInput(PaymentTerms):
    product_id: int
    quantity: TransactionQuantity
    unit_cost: Amount
    supplier: str = ""


class ContactInput(BaseModel):
    name: str = Field(min_length=1, max_length=180)
    phone: str = ""
    notes: str = ""


class CashInput(BaseModel):
    kind: Literal['receipt', 'payment', 'expense', 'capital']
    amount: Annotated[Amount, Field(gt=0)]
    contact_id: int | None = Field(default=None, gt=0)
    description: str = Field(min_length=1, max_length=240)


def lock_inventory(db, tenant_id):
    # Acquire a write lock before reading balances (SQLite ignores SELECT FOR UPDATE).
    db.execute(update(Tenant).where(Tenant.id == tenant_id).values(name=Tenant.name))


def inventory_value(db, tenant_id):
    rows = db.execute(select(Product.quantity, Product.cost).where(
        Product.tenant_id == tenant_id, Product.deleted_at.is_(None)))
    return sum((qty * cost for qty, cost in rows), Decimal('0'))


def trade_account(db, tenant_id, terms, kind):
    if terms.payment_method == 'cash':
        if terms.contact_id is not None:
            raise HTTPException(422, 'حساب شخص فقط برای معاملهٔ نسیه است')
        return 'cash'
    if terms.contact_id is None or not db.scalar(select(Contact.id).where(Contact.id == terms.contact_id,
            Contact.kind == kind, Contact.tenant_id == tenant_id)):
        raise HTTPException(422, 'برای معاملهٔ نسیه، شخص معتبر همین کسب‌وکار را انتخاب کنید')
    return 'ar' if kind == 'customer' else 'ap'


def post_document(db, tenant_id, source, source_id, description, lines):
    try:
        return ledger.post(db, tenant_id, source, source_id, description, lines)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc


class PriceCheckInput(BaseModel):
    cost: Amount
    replacement_cost: Amount | None = None
    sale_price: Amount
    target_margin_percent: Decimal = Field(default=Decimal("15"), ge=0, lt=100)


class AssistantMessage(BaseModel):
    role: str = Field(pattern="^(user|assistant)$")
    content: str = Field(min_length=1, max_length=4000)


class AssistantChatInput(BaseModel):
    message: str = Field(min_length=1, max_length=2000)
    history: list[AssistantMessage] = Field(default_factory=list, max_length=12)


def pricing_status(replacement_cost: Decimal | None, quantity: Decimal, net_amount: Decimal,
                   margin: Decimal = Decimal("15")) -> tuple[str, Decimal | None]:
    if replacement_cost is None:
        return "insufficient_data", None
    target = target_price(replacement_cost, margin)
    if net_amount < quantity * replacement_cost:
        return "critical", target
    return ("warning" if net_amount < quantity * target else "safe"), target


def product_dict(product: Product) -> dict:
    summary = profit_summary(Decimal("1"), product.sale_price, product.cost, product.replacement_cost)
    replacement_margin = summary["replacement_margin_percent"]
    status, suggested_price = pricing_status(product.replacement_cost, Decimal("1"), product.sale_price)
    return {"id": product.id, "sku": product.sku, "name": product.name, "category": product.category,
        "unit": product.unit, "quantity": product.quantity, "min_quantity": product.min_quantity,
        "cost": product.cost, "replacement_cost": product.replacement_cost, "sale_price": product.sale_price,
        "replacement_margin_percent": replacement_margin, "target_price": suggested_price,
        "pricing_status": status}


@app.get("/api/health")
def health(db: Database):
    db.execute(text("SELECT 1"))
    return {"status": "ok", "service": "marginos-api"}


@app.post("/api/auth/register", status_code=201)
def register(data: RegisterInput, db: Database):
    email = data.email.strip().lower()
    if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email):
        raise HTTPException(422, "ایمیل معتبر نیست")
    if db.scalar(select(User).where(User.email == email)):
        raise HTTPException(409, "این ایمیل قبلاً ثبت شده است")
    tenant = Tenant(name=data.business_name.strip())
    db.add(tenant)
    db.flush()
    user = User(tenant_id=tenant.id, email=email, password_hash=hash_password(data.password), role="Owner")
    db.add(user)
    db.commit()
    db.refresh(user)
    return {"access_token": issue_token(user), "token_type": "bearer", "email": user.email,
            "business_name": tenant.name, "role": user.role}


@app.post("/api/auth/login")
def login(data: LoginInput, db: Database):
    user = db.scalar(select(User).where(User.email == data.email.strip().lower()))
    if not user or not verify_password(data.password, user.password_hash):
        raise HTTPException(401, "ایمیل یا رمز عبور نادرست است")
    tenant = db.get(Tenant, user.tenant_id)
    return {"access_token": issue_token(user), "token_type": "bearer", "email": user.email,
            "business_name": tenant.name if tenant else "", "role": user.role}


@app.get("/api/auth/me")
def me(user: CurrentUser, db: Database):
    tenant = db.get(Tenant, user.tenant_id)
    return {"email": user.email, "role": user.role, "business_name": tenant.name if tenant else "",
            "is_platform_admin": user.role == PLATFORM_ROLE}


@app.get('/api/admin/users')
def platform_users(user: CurrentUser, db: Database, q: Annotated[str, Query(max_length=160)] = '',
                   limit: Annotated[int, Query(ge=1, le=100)] = 25, offset: Annotated[int, Query(ge=0)] = 0):
    if user.role != PLATFORM_ROLE:
        raise HTTPException(403, 'این بخش فقط برای مدیر سامانه است')
    stmt = select(User.id, User.email, User.role, User.tenant_id, Tenant.name.label('business_name')).join(
        Tenant, Tenant.id == User.tenant_id)
    term = q.strip()
    if term:
        stmt = stmt.where(or_(User.email.icontains(term, autoescape=True), Tenant.name.icontains(term, autoescape=True)))
    total = db.scalar(select(func.count()).select_from(stmt.subquery()))
    rows = db.execute(stmt.order_by(User.id).offset(offset).limit(limit)).mappings()
    return DecimalJSONResponse({'total': total, 'users': [dict(row) for row in rows]},
                               headers={'Cache-Control': 'private, no-store'})


@app.get("/api/products")
def list_products(user: CurrentUser, db: Database, q: str = "", limit: int = 100, offset: int = 0):
    limit = min(max(limit, 1), 200)
    stmt = select(Product).where(Product.tenant_id == user.tenant_id, Product.deleted_at.is_(None))
    if q.strip():
        pattern = f"%{q.strip()}%"
        stmt = stmt.where(Product.name.ilike(pattern) | Product.sku.ilike(pattern))
    products = db.scalars(stmt.order_by(Product.name).offset(offset).limit(limit)).all()
    return money_response([product_dict(p) for p in products])


@app.post("/api/products", status_code=201, response_class=DecimalJSONResponse)
def create_product(data: ProductInput, user: CurrentUser, db: Database):
    lock_inventory(db, user.tenant_id)
    before = inventory_value(db, user.tenant_id) if data.quantity else Decimal(0)
    product = Product(tenant_id=user.tenant_id, **data.model_dump())
    db.add(product)
    db.flush()
    if product.quantity > 0:
        db.add(InventoryMovement(tenant_id=user.tenant_id, product_id=product.id,
            kind="opening", quantity=product.quantity, unit_cost=product.cost, reference="initial-stock"))
        opening = money(before + product.quantity * product.cost) - money(before)
        post_document(db, user.tenant_id, 'opening_stock', product.id, f'موجودی اولیه: {product.name}',
                      [('inventory', opening, None), ('equity', -opening, None)])
    db.commit()
    db.refresh(product)
    return created_money_response(product_dict(product))


@app.patch("/api/products/{product_id}", response_class=DecimalJSONResponse)
def update_product(product_id: int, data: ProductPatch, user: CurrentUser, db: Database):
    lock_inventory(db, user.tenant_id)
    product = db.scalar(select(Product).where(Product.id == product_id, Product.tenant_id == user.tenant_id,
        Product.deleted_at.is_(None)))
    if not product:
        raise HTTPException(404, "کالا پیدا نشد")
    if product.quantity and 'cost' in data and data['cost'] != product.cost:
        raise HTTPException(409, 'بهای تاریخی کالای موجود از دفتر خرید تعیین می‌شود و قابل بازنویسی نیست')
    for key, value in data.items():
        setattr(product, key, value)
    db.commit()
    db.refresh(product)
    return money_response(product_dict(product))


@app.delete("/api/products/{product_id}", status_code=204)
def delete_product(product_id: int, user: CurrentUser, db: Database):
    from datetime import datetime, timezone
    lock_inventory(db, user.tenant_id)
    product = db.scalar(select(Product).where(Product.id == product_id, Product.tenant_id == user.tenant_id,
        Product.deleted_at.is_(None)))
    if not product:
        raise HTTPException(404, "کالا پیدا نشد")
    if product.quantity:
        raise HTTPException(409, 'کالای دارای موجودی را نمی‌توان از دفاتر حذف کرد')
    product.deleted_at = datetime.now(timezone.utc)
    db.commit()


@app.post("/api/purchases", status_code=201, response_class=DecimalJSONResponse)
def create_purchase(data: PurchaseInput, user: CurrentUser, db: Database):
    lock_inventory(db, user.tenant_id)
    product = db.scalar(select(Product).where(Product.id == data.product_id, Product.tenant_id == user.tenant_id,
        Product.deleted_at.is_(None)).with_for_update())
    if not product:
        raise HTTPException(404, "کالا پیدا نشد")
    account = trade_account(db, user.tenant_id, data, 'supplier')
    purchase = Purchase(tenant_id=user.tenant_id, **data.model_dump(exclude={'payment_method', 'contact_id'}))
    before = inventory_value(db, user.tenant_id)
    previous_value = product.quantity * product.cost
    previous_quantity = product.quantity
    product.cost = weighted_average_cost(previous_quantity, product.cost, data.quantity, data.unit_cost)
    product.quantity += data.quantity
    product.replacement_cost = data.unit_cost
    db.add(purchase)
    db.add(InventoryMovement(tenant_id=user.tenant_id, product_id=product.id, kind="purchase",
        quantity=data.quantity, unit_cost=data.unit_cost, reference=data.supplier))
    db.flush()
    total = money(data.quantity * data.unit_cost)
    stock_delta = money(before - previous_value + product.quantity * product.cost) - money(before)
    post_document(db, user.tenant_id, 'purchase', purchase.id, f'خرید {product.name}', [
        ('inventory', stock_delta, None), (account, -total, data.contact_id), ('expense', total-stock_delta, None)])
    db.commit()
    db.refresh(purchase)
    return created_money_response({"id": purchase.id, "product_id": product.id, "quantity": purchase.quantity,
        "unit_cost": purchase.unit_cost, "weighted_average_cost": product.cost, "stock": product.quantity})


@app.post("/api/sales", status_code=201, response_class=DecimalJSONResponse)
def create_sale(data: SaleInput, user: CurrentUser, db: Database):
    lock_inventory(db, user.tenant_id)
    product = db.scalar(select(Product).where(Product.id == data.product_id, Product.tenant_id == user.tenant_id,
        Product.deleted_at.is_(None)).with_for_update())
    if not product:
        raise HTTPException(404, "کالا پیدا نشد")
    if product.quantity < data.quantity:
        raise HTTPException(409, "موجودی برای این فروش کافی نیست")
    if data.discount > data.quantity * data.sale_price:
        raise HTTPException(422, "تخفیف نمی‌تواند از مبلغ فروش بیشتر باشد")
    account = trade_account(db, user.tenant_id, data, 'customer')
    before = inventory_value(db, user.tenant_id)
    sale = Sale(tenant_id=user.tenant_id, product_id=product.id, quantity=data.quantity,
        sale_price=data.sale_price, historical_cost=product.cost, replacement_cost=product.replacement_cost,
        discount=data.discount)
    product.quantity -= data.quantity
    db.add(sale)
    db.add(InventoryMovement(tenant_id=user.tenant_id, product_id=product.id, kind="sale",
        quantity=-data.quantity, unit_cost=product.cost, reference="sale"))
    db.flush()
    result = profit_summary(data.quantity, data.sale_price, product.cost, product.replacement_cost, data.discount)
    revenue = result['net_revenue']
    cogs = revenue - result['historical_profit']
    stock_used = money(before) - money(before - data.quantity * product.cost)
    post_document(db, user.tenant_id, 'sale', sale.id, f'فروش {product.name}', [
        (account, revenue, data.contact_id), ('sales', -revenue, None), ('cogs', cogs, None),
        ('inventory', -stock_used, None), ('expense', stock_used-cogs, None)])
    status, _ = pricing_status(product.replacement_cost, data.quantity, data.quantity * data.sale_price - data.discount)
    db.commit()
    return created_money_response({"id": sale.id, "product": product.name, "quantity": data.quantity, **result,
        "stock": product.quantity, "pricing_status": status})


@app.get("/api/sales", response_class=DecimalJSONResponse)
def list_sales(user: CurrentUser, db: Database, limit: int = 50):
    sales = db.scalars(select(Sale).where(Sale.tenant_id == user.tenant_id).order_by(Sale.created_at.desc()).limit(min(limit, 200))).all()
    result = []
    for sale in sales:
        product = db.get(Product, sale.product_id)
        result.append({"id": sale.id, "product": product.name if product else "کالای حذف‌شده",
            "quantity": sale.quantity, **profit_summary(sale.quantity, sale.sale_price, sale.historical_cost,
                sale.replacement_cost, sale.discount), "created_at": sale.created_at})
    return money_response(result)


@app.get("/api/sales/summary", response_class=DecimalJSONResponse)
def sales_summary(user: CurrentUser, db: Database):
    sales = db.scalars(select(Sale).where(Sale.tenant_id == user.tenant_id)).all()
    summaries = [profit_summary(s.quantity, s.sale_price, s.historical_cost, s.replacement_cost, s.discount) for s in sales]
    replacement = [s["replacement_profit"] for s in summaries if s["replacement_profit"] is not None]
    return money_response({"sale_count": len(sales),
        "net_revenue": money(sum((s["net_revenue"] for s in summaries), Decimal("0"))),
        "historical_profit": money(sum((s["historical_profit"] for s in summaries), Decimal("0"))),
        "replacement_profit": money(sum(replacement, Decimal("0"))) if replacement else None,
        "replacement_priced_sales": len(replacement)})


@app.get("/api/analytics/sales-daily", response_class=DecimalJSONResponse)
def daily_sales(user: CurrentUser, db: Database, limit: int = 31):
    limit = min(max(limit, 1), 366)
    sales = db.scalars(select(Sale).where(Sale.tenant_id == user.tenant_id)
        .order_by(Sale.created_at.desc()).execution_options(yield_per=500))
    by_day: dict[str, Decimal] = {}
    for sale in sales:
        day = sale.created_at.date().isoformat()
        if day not in by_day and len(by_day) == limit:
            break
        by_day[day] = by_day.get(day, Decimal("0")) + profit_summary(
            sale.quantity, sale.sale_price, sale.historical_cost, sale.replacement_cost, sale.discount)["net_revenue"]
    return money_response([{"date": day, "net_revenue": money(total)} for day, total in sorted(by_day.items())])


@app.get("/api/inventory/movements", response_class=DecimalJSONResponse)
def list_movements(user: CurrentUser, db: Database, limit: int = 100):
    rows = db.scalars(select(InventoryMovement).where(InventoryMovement.tenant_id == user.tenant_id)
        .order_by(InventoryMovement.created_at.desc()).limit(min(limit, 200))).all()
    return money_response([{"id": row.id, "product_id": row.product_id, "kind": row.kind, "quantity": row.quantity,
        "unit_cost": row.unit_cost, "reference": row.reference, "created_at": row.created_at} for row in rows])


@app.get("/api/dashboard", response_class=DecimalJSONResponse)
def dashboard(user: CurrentUser, db: Database):
    products = db.scalars(select(Product).where(Product.tenant_id == user.tenant_id, Product.deleted_at.is_(None))).all()
    sales = db.scalars(select(Sale).where(Sale.tenant_id == user.tenant_id)).all()
    profits = [profit_summary(s.quantity, s.sale_price, s.historical_cost, s.replacement_cost, s.discount) for s in sales]
    revenue = sum((p["net_revenue"] for p in profits), Decimal("0"))
    historical_profit = sum((p["historical_profit"] for p in profits), Decimal("0"))
    replacement_known = [p["replacement_profit"] for p in profits if p["replacement_profit"] is not None]
    return money_response({"sales_total": money(revenue), "historical_profit": money(historical_profit),
        "replacement_profit": money(sum(replacement_known, Decimal("0"))) if replacement_known else None,
        "replacement_priced_sales": len(replacement_known),
        "inventory_value": money(sum((p.quantity * p.cost for p in products), Decimal("0"))),
        "low_stock_count": sum(1 for p in products if p.quantity <= p.min_quantity),
        "critical_products": [{"id": p.id, "name": p.name, "quantity": p.quantity, "sale_price": p.sale_price,
            "replacement_cost": p.replacement_cost} for p in products if p.replacement_cost is not None and p.sale_price < p.replacement_cost],
        "product_count": len(products), "sale_count": len(sales)})


@app.post("/api/pricing/check", response_class=DecimalJSONResponse)
def pricing_check(data: PriceCheckInput, user: CurrentUser):
    try:
        status, suggested = pricing_status(data.replacement_cost, Decimal("1"), data.sale_price, data.target_margin_percent)
        if suggested is None:
            suggested = target_price(data.cost, data.target_margin_percent)
    except ValueError as exc:
        raise HTTPException(422, str(exc))
    summary = profit_summary(Decimal("1"), data.sale_price, data.cost, data.replacement_cost)
    reason = {"insufficient_data": "هزینه جایگزینی ثبت نشده؛ ریسک جایگزینی قابل محاسبه نیست.",
        "critical": "قیمت فروش از هزینه جایگزینی کمتر است.",
        "warning": "قیمت فروش از قیمت لازم برای حاشیه سود هدف کمتر است.",
        "safe": "قیمت فروش حاشیه سود هدف را پوشش می‌دهد."}[status]
    return money_response({**summary, "target_price": suggested, "status": status, "reason": reason})


@app.post("/api/scenarios", response_class=DecimalJSONResponse)
def scenario(data: PriceCheckInput, user: CurrentUser, purchase_increase_percent: Decimal = Decimal("0"),
             sale_change_percent: Decimal = Decimal("0")):
    base_cost = data.replacement_cost
    if base_cost is None:
        raise HTTPException(422, "برای محاسبه سناریو هزینه جایگزینی لازم است")
    base = profit_summary(Decimal("1"), data.sale_price, data.cost, base_cost)
    changed_cost = money(base_cost * (Decimal("1") + purchase_increase_percent / 100))
    changed_sale = money(data.sale_price * (Decimal("1") + sale_change_percent / 100))
    after = profit_summary(Decimal("1"), changed_sale, data.cost, changed_cost)
    return money_response({"before_profit": base["replacement_profit"], "after_profit": after["replacement_profit"],
        "change": money(after["replacement_profit"] - base["replacement_profit"]),
        "assumptions": {"purchase_increase_percent": purchase_increase_percent,
            "sale_change_percent": sale_change_percent, "units": 1, "basis": "هزینه جایگزینی"}})


@app.get("/api/contacts/{kind}")
def list_contacts(kind: str, user: CurrentUser, db: Database):
    if kind not in ("customer", "supplier"):
        raise HTTPException(404, "نوع مخاطب نامعتبر است")
    contacts = db.scalars(select(Contact).where(Contact.tenant_id == user.tenant_id, Contact.kind == kind).order_by(Contact.name)).all()
    return [{"id": c.id, "name": c.name, "phone": c.phone, "notes": c.notes} for c in contacts]


@app.post("/api/contacts/{kind}", status_code=201)
def create_contact(kind: str, data: ContactInput, user: CurrentUser, db: Database):
    if kind not in ("customer", "supplier"):
        raise HTTPException(404, "نوع مخاطب نامعتبر است")
    contact = Contact(tenant_id=user.tenant_id, kind=kind, **data.model_dump())
    db.add(contact)
    db.commit()
    db.refresh(contact)
    return {"id": contact.id, "name": contact.name, "phone": contact.phone, "notes": contact.notes}


@app.get("/api/assistant/status")
def assistant_status(user: CurrentUser):
    configured = bool(os.getenv("OPENAI_API_KEY", "").strip())
    return {"provider": "openai" if configured else "disabled", "configured": configured, "available": configured,
        "model": os.getenv("OPENAI_MODEL", "gpt-4o-mini") if configured else None,
        "message": "دستیار OpenAI آمادهٔ پاسخ‌گویی با داده‌های فضای کاری شماست." if configured else "دستیار هوشمند فعال نیست؛ OPENAI_API_KEY در Backend تنظیم نشده است."}


@app.get('/api/accounting/summary')
def accounting_summary(user: CurrentUser, db: Database):
    return money_response(ledger.summary(db, user.tenant_id))


@app.get('/api/accounting/journals')
def accounting_journals(user: CurrentUser, db: Database, limit: Annotated[int, Query(ge=1, le=200)] = 50,
                        offset: Annotated[int, Query(ge=0)] = 0):
    return money_response(ledger.journals(db, user.tenant_id, limit, offset))


@app.post('/api/accounting/cash', status_code=201)
def accounting_cash(data: CashInput, user: CurrentUser, db: Database):
    try:
        record = ledger.record_cash(db, user.tenant_id, data.kind, data.amount, data.contact_id, data.description)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    db.commit()
    return {'recorded': True, 'id': record.id}


@app.post('/api/accounting/vouchers', status_code=201)
def accounting_voucher(data: VoucherCreate, user: CurrentUser, db: Database):
    try:
        record = create_voucher(db, user.tenant_id, data)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    db.commit()
    return {'recorded': True, 'id': record.id}


@app.post("/api/assistant/chat")
def assistant_chat(data: AssistantChatInput, user: CurrentUser, db: Database):
    return ask_openai(data.message.strip(), [message.model_dump() for message in data.history], db, user)
