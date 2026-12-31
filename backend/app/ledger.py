from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy import DateTime, ForeignKey, Numeric, String, Text, UniqueConstraint, cast, select, update
from sqlalchemy.orm import Mapped, Session, mapped_column

from .finance import CENT
from .models import Base, Contact


CHART = {
    "cash": "وجه نقد", "ar": "حساب‌های دریافتنی", "inventory": "موجودی کالا",
    "ap": "حساب‌های پرداختنی", "equity": "سرمایه", "sales": "درآمد فروش",
    "cogs": "بهای تمام‌شده کالای فروش‌رفته", "expense": "هزینه‌ها",
}
PARTY_KIND = {"ar": "customer", "ap": "supplier"}
ZERO = Decimal("0.00")
MAX_AMOUNT = Decimal("9999999999999999.99")


class Journal(Base):
    __tablename__ = "journals"
    __table_args__ = (UniqueConstraint("tenant_id", "source", "source_id", name="uq_journals_tenant_source"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    tenant_id: Mapped[int] = mapped_column(ForeignKey("tenants.id"), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    description: Mapped[str] = mapped_column(Text)
    source: Mapped[str] = mapped_column(String(40))
    source_id: Mapped[int | None] = mapped_column(nullable=True)


class Posting(Base):
    __tablename__ = "postings"

    id: Mapped[int] = mapped_column(primary_key=True)
    journal_id: Mapped[int] = mapped_column(ForeignKey("journals.id"), index=True)
    account: Mapped[str] = mapped_column(String(20))
    contact_id: Mapped[int | None] = mapped_column(ForeignKey("contacts.id"), index=True, nullable=True)
    amount: Mapped[Decimal] = mapped_column(Numeric(18, 2))


def _amount(value: Decimal) -> Decimal:
    if (not isinstance(value, Decimal) or not value.is_finite() or value.copy_abs() > MAX_AMOUNT
            or value != value.quantize(CENT)):
        raise ValueError("مبلغ باید در محدوده مجاز و حداکثر با دو رقم اعشار باشد")
    return value.quantize(CENT)


def post(db: Session, tenant_id: int, source: str, source_id: int | None, description: str,
         lines: list[tuple[str, Decimal, int | None]]) -> Journal | None:
    entries = []
    parties = set()
    for account, value, contact_id in lines:
        amount = _amount(value)
        if amount == ZERO:
            continue
        if account not in CHART:
            raise ValueError("حساب نامعتبر است")
        if (account in PARTY_KIND) != (contact_id is not None):
            raise ValueError("طرف حساب برای این سطر سند نامعتبر است")
        if contact_id is not None:
            parties.add((contact_id, PARTY_KIND[account]))
        # At this magnitude SQLite NUMERIC affinity can discard cents. Reject
        # a loss rather than persist amounts that no longer balance on read.
        if amount.copy_abs() >= 2**46 and db.get_bind().dialect.name == "sqlite":
            if db.scalar(select(cast(amount, Numeric(18, 2)))) != amount:
                raise ValueError("ذخیره دقیق این مبلغ در پایگاه داده ممکن نیست")
        entries.append((account, amount, contact_id))

    if not entries:
        return None
    if sum((entry[1] for entry in entries), ZERO) != ZERO:
        raise ValueError("جمع بدهکار و بستانکار سند برابر نیست")
    for contact_id, kind in parties:
        if db.scalar(select(Contact.id).where(Contact.id == contact_id, Contact.tenant_id == tenant_id,
                                              Contact.kind == kind)) is None:
            raise ValueError("طرف حساب نامعتبر است")

    journal = Journal(tenant_id=tenant_id, source=source, source_id=source_id, description=description)
    db.add(journal)
    db.flush()
    db.add_all([Posting(journal_id=journal.id, account=account, amount=amount, contact_id=contact_id)
                for account, amount, contact_id in entries])
    db.flush()
    return journal


def record_cash(db: Session, tenant_id: int, kind: str, amount: Decimal, contact_id: int | None,
                description: str) -> Journal:
    accounts = {"expense": ("expense", "cash"), "capital": ("cash", "equity"),
                "receipt": ("cash", "ar"), "payment": ("ap", "cash")}
    amount = _amount(amount)
    if kind not in accounts or amount <= ZERO:
        raise ValueError("نوع تراکنش یا مبلغ نامعتبر است")
    debit, credit = accounts[kind]
    if kind in ("receipt", "payment"):
        account = "ar" if kind == "receipt" else "ap"
        # This write locks the party through the caller's transaction on both
        # SQLite and PostgreSQL, before any decision based on its balance.
        locked = db.execute(update(Contact).where(Contact.id == contact_id, Contact.tenant_id == tenant_id,
                            Contact.kind == PARTY_KIND[account]).values(notes=Contact.notes)
                            .execution_options(synchronize_session=False))
        if locked.rowcount != 1:
            raise ValueError("طرف حساب نامعتبر است")
        outstanding = sum(db.scalars(select(Posting.amount).join(Journal).where(
            Journal.tenant_id == tenant_id, Posting.account == account, Posting.contact_id == contact_id)), ZERO)
        if amount > (outstanding if account == "ar" else -outstanding):
            raise ValueError("مبلغ تسویه بیشتر از مانده طرف حساب است")
    elif contact_id is not None:
        raise ValueError("این تراکنش طرف حساب ندارد")
    journal = post(db, tenant_id, kind, None, description, [
        (debit, amount, contact_id if debit in PARTY_KIND else None),
        (credit, -amount, contact_id if credit in PARTY_KIND else None)])
    assert journal is not None  # amount is strictly positive
    return journal


def summary(db: Session, tenant_id: int) -> dict:
    debits = dict.fromkeys(CHART, ZERO)
    credits = dict.fromkeys(CHART, ZERO)
    parties = {row.id: {"contact_id": row.id, "name": row.name, "kind": row.kind, "balance": ZERO}
               for row in db.execute(select(Contact.id, Contact.name, Contact.kind)
                                     .where(Contact.tenant_id == tenant_id).order_by(Contact.id))}
    for account, amount, contact_id in db.execute(select(Posting.account, Posting.amount, Posting.contact_id)
                                                  .join(Journal).where(Journal.tenant_id == tenant_id)):
        if amount > ZERO:
            debits[account] += amount
        else:
            credits[account] -= amount
        if contact_id in parties:
            parties[contact_id]["balance"] += amount if account == "ar" else -amount

    b = {account: debits[account] - credits[account] for account in CHART}
    profit = -b["sales"] - b["cogs"] - b["expense"]
    assets = b["cash"] + b["ar"] + b["inventory"]
    equity = -b["equity"] + profit
    return {"cash": b["cash"], "receivables": b["ar"], "payables": -b["ap"], "inventory": b["inventory"],
            "revenue": -b["sales"], "cogs": b["cogs"], "expenses": b["expense"], "profit": profit,
            "assets": assets, "liabilities": -b["ap"], "equity": equity, "balanced": assets == equity - b["ap"],
            "trial_balance": [{"account": a, "label": label, "debit": debits[a], "credit": credits[a],
                               "balance": b[a]} for a, label in CHART.items()], "parties": list(parties.values())}


def journals(db: Session, tenant_id: int, limit: int, offset: int) -> list[dict]:
    if limit < 0 or offset < 0:
        raise ValueError("محدوده صفحه نامعتبر است")
    page = (select(Journal).where(Journal.tenant_id == tenant_id).order_by(Journal.created_at.desc(), Journal.id.desc())
            .limit(limit).offset(offset).subquery())
    rows = db.execute(select(page, Posting.account, Posting.amount).join(Posting, Posting.journal_id == page.c.id)
                      .order_by(page.c.created_at.desc(), page.c.id.desc(), Posting.id))
    result = []
    for row in rows:
        if not result or row.id != result[-1]["id"]:
            result.append({"id": row.id, "source": row.source, "source_id": row.source_id,
                           "description": row.description, "created_at": row.created_at, "lines": []})
        result[-1]["lines"].append({"account": row.account, "label": CHART[row.account],
                                    "debit": max(row.amount, ZERO), "credit": max(-row.amount, ZERO)})
    return result
