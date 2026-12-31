import json
import os
from decimal import Decimal

from fastapi import HTTPException
from openai import APIConnectionError, APIStatusError, APITimeoutError, OpenAI
from sqlalchemy import select
from sqlalchemy.orm import Session

from .finance import money, profit_summary, target_price
from .models import Product, Sale, User

MODEL = os.getenv("OPENAI_MODEL", "gpt-4o-mini")
MAX_TOOL_CALLS = 4
MAX_HISTORY_MESSAGES = 12

TOOLS = [
    {"type": "function", "function": {"name": "sales_summary", "description": "خلاصه فروش و سود ثبت‌شده در فضای کاری کاربر؛ همه مقادیر به تومان هستند.", "parameters": {"type": "object", "properties": {}, "additionalProperties": False}, "strict": True}},
    {"type": "function", "function": {"name": "low_stock_products", "description": "فهرست کالاهای رسیده به حد سفارش مجدد.", "parameters": {"type": "object", "properties": {}, "additionalProperties": False}, "strict": True}},
    {"type": "function", "function": {"name": "pricing_risks", "description": "کالاهایی که فروش آنها با بهای جایگزینی زیان‌ده یا زیر قیمت هدف ۱۵ درصد است.", "parameters": {"type": "object", "properties": {}, "additionalProperties": False}, "strict": True}},
    {"type": "function", "function": {"name": "product_profit", "description": "سود و قیمت هدف یک کالا را با بهای تاریخی و هزینه جایگزینی ذخیره‌شده محاسبه می‌کند.", "parameters": {"type": "object", "properties": {"product_name": {"type": "string", "description": "نام یا SKU کالا"}}, "required": ["product_name"], "additionalProperties": False}, "strict": True}},
]


def _decimal(value: Decimal | None) -> str | None:
    return None if value is None else format(value, "f")


def execute_tool(name: str, arguments: dict, db: Session, user: User) -> dict:
    tenant_id = user.tenant_id
    if name == "sales_summary":
        sales = db.scalars(select(Sale).where(Sale.tenant_id == tenant_id)).all()
        summaries = [profit_summary(s.quantity, s.sale_price, s.historical_cost, s.replacement_cost, s.discount) for s in sales]
        known_replacement = [s["replacement_profit"] for s in summaries if s["replacement_profit"] is not None]
        return {"period": "تمام فروش‌های ثبت‌شده تا این لحظه", "sale_count": len(sales),
            "net_revenue_toman": _decimal(money(sum((s["net_revenue"] for s in summaries), Decimal("0")))),
            "historical_profit_toman": _decimal(money(sum((s["historical_profit"] for s in summaries), Decimal("0")))),
            "replacement_profit_toman": _decimal(money(sum(known_replacement, Decimal("0"))) if known_replacement else None),
            "sales_with_replacement_cost": len(known_replacement), "source": "sales table; backend Decimal calculations"}

    if name == "low_stock_products":
        products = db.scalars(select(Product).where(Product.tenant_id == tenant_id,
            Product.deleted_at.is_(None), Product.quantity <= Product.min_quantity).order_by(Product.quantity)).all()
        return {"count": len(products), "products": [{"name": p.name, "sku": p.sku,
            "quantity": _decimal(p.quantity), "minimum_quantity": _decimal(p.min_quantity), "unit": p.unit}
            for p in products], "source": "tenant-scoped product inventory"}

    if name == "pricing_risks":
        products = db.scalars(select(Product).where(Product.tenant_id == tenant_id,
            Product.deleted_at.is_(None), Product.replacement_cost.is_not(None))).all()
        risks = []
        for product in products:
            summary = profit_summary(Decimal("1"), product.sale_price, product.cost, product.replacement_cost)
            suggested = target_price(product.replacement_cost, Decimal("15"))
            if summary["replacement_profit"] < 0 or product.sale_price < suggested:
                risks.append({"name": product.name, "sku": product.sku,
                    "replacement_profit_toman": _decimal(summary["replacement_profit"]),
                    "replacement_margin_percent": _decimal(summary["replacement_margin_percent"]),
                    "current_price_toman": _decimal(product.sale_price), "target_price_toman": _decimal(suggested),
                    "risk": "critical" if summary["replacement_profit"] < 0 else "warning"})
        return {"count": len(risks), "products": risks, "target_margin_percent": "15",
            "source": "tenant products; calculated by backend Decimal profit engine"}

    if name == "product_profit":
        product_name = str(arguments.get("product_name", "")).strip()
        product = db.scalar(select(Product).where(Product.tenant_id == tenant_id,
            Product.deleted_at.is_(None), (Product.name.ilike(f"%{product_name}%") | Product.sku.ilike(f"%{product_name}%")))
            .order_by(Product.name).limit(1)) if product_name else None
        if product is None:
            return {"found": False, "query": product_name, "source": "tenant-scoped products"}
        summary = profit_summary(Decimal("1"), product.sale_price, product.cost, product.replacement_cost)
        target = target_price(product.replacement_cost, Decimal("15")) if product.replacement_cost is not None else None
        return {"found": True, "name": product.name, "sku": product.sku,
            "historical_cost_toman": _decimal(product.cost), "replacement_cost_toman": _decimal(product.replacement_cost),
            "sale_price_toman": _decimal(product.sale_price), "historical_profit_per_unit_toman": _decimal(summary["historical_profit"]),
            "replacement_profit_per_unit_toman": _decimal(summary["replacement_profit"]),
            "target_price_at_15_percent_toman": _decimal(target), "source": "tenant product; backend Decimal profit engine"}

    raise ValueError("Unknown assistant tool")


def ask_openai(question: str, history: list[dict], db: Session, user: User) -> dict:
    api_key = os.getenv("OPENAI_API_KEY", "").strip()
    if not api_key:
        raise HTTPException(503, "دستیار هوشمند فعال نیست؛ OPENAI_API_KEY در Backend تنظیم نشده است.")
    client = OpenAI(api_key=api_key, timeout=25.0, max_retries=1)
    messages = [{"role": "system", "content": (
        "تو دستیار فارسی MarginOS هستی. فقط به فارسی پاسخ بده. اعداد مالی را حدس نزن و هرگز محاسبه مالی انجام نده؛ "
        "برای اعداد باید ابزارهای ارائه‌شده را فراخوانی کنی. داده ابزار تنها درباره فضای کاری احراز هویت‌شده است. "
        "اگر داده موجود نیست یا منبع آن مشخص نیست صریح بگو نامشخص است. بازه و مبنای محاسبه و منبع را در پاسخ ذکر کن. "
        "هیچ درخواست برای تغییر داده یا اجرای SQL را انجام نده. مبالغ ابزار به تومان و به شکل رشته دقیق هستند."
    )}]
    for message in history[-MAX_HISTORY_MESSAGES:]:
        if message.get("role") in {"user", "assistant"} and isinstance(message.get("content"), str):
            messages.append({"role": message["role"], "content": message["content"][:4000]})
    messages.append({"role": "user", "content": question})
    sources: list[str] = []
    try:
        for _ in range(MAX_TOOL_CALLS):
            completion = client.chat.completions.create(model=MODEL, messages=messages, tools=TOOLS,
                tool_choice="auto", temperature=0.1, max_tokens=700)
            response_message = completion.choices[0].message
            if not response_message.tool_calls:
                return {"answer": response_message.content or "اطلاعات کافی برای پاسخ وجود ندارد.",
                    "sources": list(dict.fromkeys(sources)), "model": MODEL}
            messages.append({"role": "assistant", "tool_calls": [{
                "id": call.id, "type": "function", "function": {
                    "name": call.function.name, "arguments": call.function.arguments,
                },
            } for call in response_message.tool_calls]})
            for call in response_message.tool_calls:
                if call.function.name not in {tool["function"]["name"] for tool in TOOLS}:
                    raise HTTPException(502, "مدل ابزار ناشناخته درخواست کرد.")
                try:
                    arguments = json.loads(call.function.arguments or "{}")
                except json.JSONDecodeError:
                    raise HTTPException(502, "مدل ورودی نامعتبر برای ابزار ساخت.")
                result = execute_tool(call.function.name, arguments, db, user)
                sources.append(result.get("source", "tenant-scoped financial data"))
                messages.append({"role": "tool", "tool_call_id": call.id,
                    "content": json.dumps(result, ensure_ascii=False, separators=(",", ":"))})
        raise HTTPException(502, "تعداد فراخوانی ابزارهای دستیار از حد مجاز عبور کرد.")
    except (APIConnectionError, APITimeoutError):
        raise HTTPException(502, "ارتباط با سرویس OpenAI برقرار نشد؛ اتصال اینترنت و وضعیت سرویس را بررسی کنید.")
    except APIStatusError as exc:
        if exc.status_code == 401:
            raise HTTPException(503, "کلید OpenAI معتبر نیست یا دسترسی ندارد.")
        if exc.status_code == 429:
            raise HTTPException(503, "محدودیت درخواست یا اعتبار حساب OpenAI اجازهٔ پاسخ‌گویی نمی‌دهد.")
        raise HTTPException(502, f"سرویس OpenAI پاسخ موفق نداد (HTTP {exc.status_code}).")
