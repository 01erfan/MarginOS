from pathlib import Path
import sqlite3

import pytest
from alembic import command
from alembic.config import Config

from app import settings


@pytest.fixture()
def legacy_database(tmp_path, monkeypatch):
    path = tmp_path / "cutover.sqlite"
    monkeypatch.setattr(settings, "DATABASE_URL", f"sqlite:///{path.as_posix()}")
    config = Config()
    config.set_main_option("script_location", str(Path(__file__).resolve().parents[1] / "migrations"))
    command.upgrade(config, "0001_initial")
    return path, config


def test_opening_inventory_cutover(legacy_database):
    path, config = legacy_database
    with sqlite3.connect(path) as db:
        db.executescript("""
            INSERT INTO tenants VALUES (1, 'a', '2020-01-01'), (2, 'b', '2020-01-01'), (3, 'c', '2020-01-01');
            INSERT INTO products (id, tenant_id, sku, name, category, unit, quantity, min_quantity,
                                  cost, replacement_cost, sale_price, deleted_at) VALUES
                (1, 1, 'a', 'a', '', '', 1.002, 0, 1, 80, 90, NULL),
                (2, 1, 'b', 'b', '', '', 0.003, 0, 1, 80, 90, NULL),
                (3, 1, 'c', 'c', '', '', 90, 0, 1, 80, 90, '2020-01-01'),
                (4, 2, 'd', 'd', '', '', 2.5, 0, 2.01, NULL, 80, NULL),
                (5, 3, 'e', 'e', '', '', 0, 0, 100, 80, 90, NULL);
            INSERT INTO sales VALUES (1, 1, 1, 5, 89, 1, 2, 3, '2020-01-01');
            INSERT INTO purchases VALUES (1, 2, 4, 9, 7, 'supplier', '2020-01-01');
            INSERT INTO inventory_movements VALUES (1, 1, 1, 'purchase', 25, 55, '', '2020-01-01');
            INSERT INTO contacts VALUES (1, 2, 'supplier', 'supplier', '', '');
        """)
        operational = ("tenants", "products", "users", "sales", "purchases", "inventory_movements", "contacts")

        def snapshot():
            return [db.execute(f"SELECT * FROM {table} ORDER BY id").fetchall() for table in operational]

        before = snapshot()
        for attempt in range(2):
            command.upgrade(config, "0002_ledger")
            assert db.execute("SELECT tenant_id, source, source_id FROM journals ORDER BY tenant_id").fetchall() == [
                (1, "opening_cutover", None), (2, "opening_cutover", None)]
            assert db.execute("""
                SELECT j.tenant_id, p.account, p.amount, p.contact_id FROM postings AS p
                JOIN journals AS j ON j.id = p.journal_id ORDER BY j.tenant_id, p.account
            """).fetchall() == [(1, "equity", -1.01, None), (1, "inventory", 1.01, None),
                                (2, "equity", -5.03, None), (2, "inventory", 5.03, None)]
            assert snapshot() == before
            if attempt == 0:
                command.downgrade(config, "0001_initial")
                assert not db.execute("SELECT name FROM sqlite_master WHERE name IN ('journals','postings')").fetchall()
                assert snapshot() == before


def test_unrepresentable_opening_rejected_before_schema_changes(legacy_database):
    path, config = legacy_database
    with sqlite3.connect(path) as db:
        db.executescript("""
            INSERT INTO tenants VALUES (1, 'a', '2020-01-01');
            INSERT INTO products VALUES (1, 1, '', 'a', '', '', 100000000000001, 0, 1.01, NULL, 0, NULL);
        """)
        with pytest.raises(ValueError, match="cannot store opening inventory"):
            command.upgrade(config, "0002_ledger")
        assert db.execute("SELECT version_num FROM alembic_version").fetchone() == ("0001_initial",)
        assert not db.execute("SELECT name FROM sqlite_master WHERE name IN ('journals','postings')").fetchall()
