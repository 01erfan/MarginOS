"""Create the initial tenant, catalog, sales and inventory schema."""
from alembic import op
import sqlalchemy as sa

revision = "0001_initial"
down_revision = None
branch_labels = None
depends_on = None


def upgrade():
    op.create_table("tenants", sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("name", sa.String(160), nullable=False), sa.Column("created_at", sa.DateTime(timezone=True), nullable=False))
    op.create_table("users", sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("tenant_id", sa.Integer(), sa.ForeignKey("tenants.id"), nullable=False),
        sa.Column("email", sa.String(255), nullable=False), sa.Column("password_hash", sa.String(256), nullable=False),
        sa.Column("role", sa.String(30), nullable=False))
    op.create_index("ix_users_tenant_id", "users", ["tenant_id"])
    op.create_index("ix_users_email", "users", ["email"], unique=True)
    op.create_table("products", sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("tenant_id", sa.Integer(), sa.ForeignKey("tenants.id"), nullable=False),
        sa.Column("sku", sa.String(80), nullable=False), sa.Column("name", sa.String(180), nullable=False),
        sa.Column("category", sa.String(120), nullable=False), sa.Column("unit", sa.String(40), nullable=False),
        sa.Column("quantity", sa.Numeric(18, 3), nullable=False), sa.Column("min_quantity", sa.Numeric(18, 3), nullable=False),
        sa.Column("cost", sa.Numeric(18, 2), nullable=False), sa.Column("replacement_cost", sa.Numeric(18, 2)),
        sa.Column("sale_price", sa.Numeric(18, 2), nullable=False), sa.Column("deleted_at", sa.DateTime(timezone=True)))
    op.create_index("ix_products_tenant_id", "products", ["tenant_id"])
    op.create_table("inventory_movements", sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("tenant_id", sa.Integer(), sa.ForeignKey("tenants.id"), nullable=False),
        sa.Column("product_id", sa.Integer(), sa.ForeignKey("products.id"), nullable=False),
        sa.Column("kind", sa.String(30), nullable=False), sa.Column("quantity", sa.Numeric(18, 3), nullable=False),
        sa.Column("unit_cost", sa.Numeric(18, 2), nullable=False), sa.Column("reference", sa.String(120), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False))
    op.create_index("ix_inventory_movements_tenant_id", "inventory_movements", ["tenant_id"])
    op.create_index("ix_inventory_movements_product_id", "inventory_movements", ["product_id"])
    op.create_table("sales", sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("tenant_id", sa.Integer(), sa.ForeignKey("tenants.id"), nullable=False),
        sa.Column("product_id", sa.Integer(), sa.ForeignKey("products.id"), nullable=False),
        sa.Column("quantity", sa.Numeric(18, 3), nullable=False), sa.Column("sale_price", sa.Numeric(18, 2), nullable=False),
        sa.Column("historical_cost", sa.Numeric(18, 2), nullable=False), sa.Column("replacement_cost", sa.Numeric(18, 2)),
        sa.Column("discount", sa.Numeric(18, 2), nullable=False), sa.Column("created_at", sa.DateTime(timezone=True), nullable=False))
    op.create_index("ix_sales_tenant_id", "sales", ["tenant_id"])
    op.create_index("ix_sales_product_id", "sales", ["product_id"])
    op.create_table("purchases", sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("tenant_id", sa.Integer(), sa.ForeignKey("tenants.id"), nullable=False),
        sa.Column("product_id", sa.Integer(), sa.ForeignKey("products.id"), nullable=False),
        sa.Column("quantity", sa.Numeric(18, 3), nullable=False), sa.Column("unit_cost", sa.Numeric(18, 2), nullable=False),
        sa.Column("supplier", sa.String(180), nullable=False), sa.Column("created_at", sa.DateTime(timezone=True), nullable=False))
    op.create_index("ix_purchases_tenant_id", "purchases", ["tenant_id"])
    op.create_index("ix_purchases_product_id", "purchases", ["product_id"])
    op.create_table("contacts", sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("tenant_id", sa.Integer(), sa.ForeignKey("tenants.id"), nullable=False),
        sa.Column("kind", sa.String(20), nullable=False), sa.Column("name", sa.String(180), nullable=False),
        sa.Column("phone", sa.String(40), nullable=False), sa.Column("notes", sa.Text(), nullable=False))
    op.create_index("ix_contacts_tenant_id", "contacts", ["tenant_id"])


def downgrade():
    op.drop_index("ix_contacts_tenant_id", table_name="contacts")
    op.drop_table("contacts")
    op.drop_index("ix_purchases_product_id", table_name="purchases")
    op.drop_index("ix_purchases_tenant_id", table_name="purchases")
    op.drop_table("purchases")
    op.drop_index("ix_sales_product_id", table_name="sales")
    op.drop_index("ix_sales_tenant_id", table_name="sales")
    op.drop_table("sales")
    op.drop_index("ix_inventory_movements_product_id", table_name="inventory_movements")
    op.drop_index("ix_inventory_movements_tenant_id", table_name="inventory_movements")
    op.drop_table("inventory_movements")
    op.drop_index("ix_products_tenant_id", table_name="products")
    op.drop_table("products")
    op.drop_index("ix_users_email", table_name="users")
    op.drop_index("ix_users_tenant_id", table_name="users")
    op.drop_table("users")
    op.drop_table("tenants")
