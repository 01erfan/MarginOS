"""Create the ledger and recognize inventory on hand at cutover."""
from datetime import datetime, timezone
from decimal import Decimal, ROUND_HALF_UP, localcontext

from alembic import context, op
import sqlalchemy as sa

revision = "0002_ledger"
down_revision = "0001_initial"
branch_labels = None
depends_on = None


def upgrade():
    if context.is_offline_mode():
        raise RuntimeError("0002_ledger requires an online connection to value existing inventory")

    bind = op.get_bind()
    products = sa.table("products", sa.column("tenant_id"), sa.column("quantity"),
                        sa.column("cost"), sa.column("deleted_at"))
    rows = sa.select(products.c.tenant_id, products.c.quantity, products.c.cost).where(
        products.c.deleted_at.is_(None))
    totals = {}
    with localcontext() as ctx:
        ctx.prec = 60  # Two 18-digit inputs plus room to sum all rows.
        for tenant_id, quantity, cost in bind.execute(rows):
            # SQLite can return floats; recover their decimal representation before arithmetic.
            totals[tenant_id] = totals.get(tenant_id, Decimal(0)) + Decimal(str(quantity)) * Decimal(str(cost))
        for tenant_id, value in totals.items():
            amount = value.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
            if abs(amount) >= 10**16:
                raise ValueError(f"Opening inventory for tenant {tenant_id} exceeds Numeric(18,2)")
            if bind.dialect.name == "sqlite" and abs(amount) >= 2**46:
                if bind.scalar(sa.select(sa.cast(amount, sa.Numeric(18, 2)))) != amount:
                    raise ValueError(f"SQLite cannot store opening inventory for tenant {tenant_id} exactly")
            totals[tenant_id] = amount

    journals = op.create_table("journals",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("tenant_id", sa.Integer(), sa.ForeignKey("tenants.id"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("source", sa.String(40), nullable=False),
        sa.Column("source_id", sa.Integer(), nullable=True),
        sa.UniqueConstraint("tenant_id", "source", "source_id", name="uq_journals_tenant_source"))
    op.create_index("ix_journals_tenant_id", "journals", ["tenant_id"])
    postings = op.create_table("postings",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("journal_id", sa.Integer(), sa.ForeignKey("journals.id"), nullable=False),
        sa.Column("account", sa.String(20), nullable=False),
        sa.Column("contact_id", sa.Integer(), sa.ForeignKey("contacts.id"), nullable=True),
        sa.Column("amount", sa.Numeric(18, 2), nullable=False))
    op.create_index("ix_postings_journal_id", "postings", ["journal_id"])
    op.create_index("ix_postings_contact_id", "postings", ["contact_id"])

    cutover = datetime.now(timezone.utc)
    for tenant_id, amount in totals.items():
        if not amount:
            continue
        journal_id = bind.execute(journals.insert().values(tenant_id=tenant_id, created_at=cutover,
            description="موجودی اول دوره", source="opening_cutover", source_id=None)).inserted_primary_key[0]
        bind.execute(postings.insert(), [
            {"journal_id": journal_id, "account": "inventory", "amount": amount},
            {"journal_id": journal_id, "account": "equity", "amount": -amount},
        ])


def downgrade():
    op.drop_table("postings")
    op.drop_table("journals")
