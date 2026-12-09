import sqlite3

from app.db import database


def test_order_migration_adds_alternative_phone_to_existing_sqlite_database():
    connection = sqlite3.connect(":memory:")
    connection.execute(
        "CREATE TABLE orders (id TEXT PRIMARY KEY, total REAL, source TEXT)"
    )

    database.migrate_orders_table(connection.cursor(), connection)

    columns = {
        row[1] for row in connection.execute("PRAGMA table_info(orders)").fetchall()
    }
    assert "alternative_phone" in columns
    connection.close()


def test_save_order_persists_checkout_contact_numbers(monkeypatch, tmp_path):
    database_path = tmp_path / "orders.db"
    connection = sqlite3.connect(database_path)
    connection.execute(
        """
        CREATE TABLE orders (
            id TEXT PRIMARY KEY, idempotency_key TEXT, order_number INTEGER,
            customer_id TEXT, rider_id TEXT, status TEXT, items TEXT,
            subtotal REAL, delivery_fee REAL, tax REAL, total REAL,
            delivery_address TEXT, delivery_notes TEXT, payment_method TEXT,
            payment_status TEXT, delivery_fee_payment_method TEXT,
            remaining_due REAL, coupon_code TEXT, discount_amount REAL,
            payment_screenshot TEXT, customer_phone TEXT, alternative_phone TEXT,
            delivery_location_url TEXT, customer_name TEXT, source TEXT
        )
        """
    )
    connection.execute(
        "CREATE TABLE order_status_history (id TEXT, order_id TEXT, status TEXT, changed_at TEXT)"
    )
    connection.close()
    monkeypatch.setattr(database, "get_connection", lambda: sqlite3.connect(database_path))
    monkeypatch.setattr(database, "get_cursor", lambda conn: conn.cursor())
    monkeypatch.setattr(database, "is_postgres", lambda _connection: False)

    saved = database.save_order(
        {
            "id": "order-one",
            "customer_id": "customer-one",
            "status": "pending",
            "items": [],
            "subtotal": 100,
            "delivery_fee": 50,
            "tax": 0,
            "total": 150,
            "delivery_address": "Kathmandu",
            "delivery_notes": None,
            "customer_phone": "9812345678",
            "alternative_phone": "9801234567",
        }
    )

    assert saved["alternative_phone"] == "9801234567"
    with sqlite3.connect(database_path) as saved_connection:
        assert saved_connection.execute(
            "SELECT customer_phone, alternative_phone FROM orders WHERE id = ?",
            ("order-one",),
        ).fetchone() == ("9812345678", "9801234567")
