import sqlite3

import pytest
from fastapi import HTTPException

from app.api.v1.endpoints import inventory
import app.db.database as database


def test_set_stock_only_allows_decreases_and_records_ledger(tmp_path, monkeypatch):
    database_path = tmp_path / "inventory.db"
    connection = sqlite3.connect(database_path)
    connection.executescript(
        """
        CREATE TABLE products (id TEXT PRIMARY KEY, name TEXT NOT NULL, stockquantity INTEGER);
        INSERT INTO products (id, name, stockquantity) VALUES ('product-1', 'Test product', 12);
        CREATE TABLE inventory_movements (
            id TEXT PRIMARY KEY,
            product_id TEXT,
            product_name TEXT NOT NULL,
            movement_type TEXT NOT NULL,
            quantity INTEGER NOT NULL CHECK (quantity > 0),
            previous_quantity INTEGER NOT NULL CHECK (previous_quantity >= 0),
            new_quantity INTEGER NOT NULL CHECK (new_quantity >= 0),
            reason TEXT,
            created_by TEXT
        );
        """
    )
    connection.close()
    monkeypatch.setattr(inventory, "get_connection", lambda: sqlite3.connect(database_path))
    monkeypatch.setattr(inventory, "is_postgres", lambda _: False)

    with pytest.raises(HTTPException) as increase_error:
        inventory.set_inventory_stock(
            "product-1",
            inventory.InventoryStockSet(stock_quantity=15, reason="Unreceived stock"),
            {"id": "admin-1"},
        )
    adjusted = inventory.set_inventory_stock(
        "product-1",
        inventory.InventoryStockSet(stock_quantity=0, reason="Damaged stock"),
        {"id": "admin-1"},
    )
    unchanged = inventory.set_inventory_stock(
        "product-1",
        inventory.InventoryStockSet(stock_quantity=0, reason="Count confirmed"),
        {"id": "admin-1"},
    )

    assert increase_error.value.status_code == 409
    assert adjusted["movement_type"] == "subtract"
    assert (adjusted["quantity"], adjusted["previous_quantity"], adjusted["new_quantity"]) == (12, 12, 0)
    assert unchanged["unchanged"]

    connection = sqlite3.connect(database_path)
    stock_quantity = connection.execute(
        "SELECT stockquantity FROM products WHERE id = 'product-1'"
    ).fetchone()[0]
    movements = connection.execute(
        "SELECT movement_type, quantity, previous_quantity, new_quantity FROM inventory_movements ORDER BY rowid"
    ).fetchall()
    connection.close()

    assert stock_quantity == 0
    assert movements == [("subtract", 12, 12, 0)]


def test_save_order_records_order_and_sale_movement(tmp_path, monkeypatch):
    database_path = tmp_path / "orders.db"
    connection = sqlite3.connect(database_path)
    connection.executescript(
        """
        CREATE TABLE products (
            id TEXT PRIMARY KEY, name TEXT NOT NULL, price REAL NOT NULL,
            stockQuantity INTEGER, inStock INTEGER
        );
        INSERT INTO products VALUES ('product-1', 'Test product', 25, 3, 1);
        CREATE TABLE orders (
            id TEXT PRIMARY KEY, idempotency_key TEXT, order_number INTEGER, customer_id TEXT,
            rider_id TEXT, status TEXT, items TEXT, subtotal REAL, delivery_fee REAL,
            tax REAL, total REAL, delivery_address TEXT, delivery_notes TEXT,
            payment_method TEXT, payment_status TEXT, delivery_fee_payment_method TEXT,
            remaining_due REAL,
            coupon_code TEXT, discount_amount REAL, payment_screenshot TEXT,
            customer_phone TEXT, delivery_location_url TEXT,
            customer_name TEXT, source TEXT
        );
        CREATE TABLE order_status_history (
            id TEXT PRIMARY KEY, order_id TEXT, status TEXT, changed_at TEXT
        );
        CREATE TABLE inventory_movements (
            id TEXT PRIMARY KEY, product_id TEXT, product_name TEXT, movement_type TEXT,
            quantity INTEGER, previous_quantity INTEGER, new_quantity INTEGER,
            reason TEXT, reference_id TEXT, created_by TEXT
        );
        """
    )
    connection.close()
    monkeypatch.setattr(database, "get_connection", lambda: sqlite3.connect(database_path))
    monkeypatch.setattr(database, "is_postgres", lambda _: False)

    order = database.save_order({
        "id": "order-1",
        "idempotency_key": "order-1",
        "customer_id": "customer-1",
        "rider_id": None,
        "status": "pending",
        "items": [{"product_id": "product-1", "name": "Test product", "quantity": 2, "price": 25}],
        "subtotal": 50,
        "delivery_fee": 0,
        "tax": 0,
        "total": 50,
        "delivery_address": "Test address",
        "delivery_notes": None,
        "payment_method": "cod",
        "payment_status": "pending",
        "delivery_fee_payment_method": None,
        "coupon_code": None,
        "discount_amount": 0,
        "payment_screenshot": "receipt.png",
        "customer_phone": None,
        "delivery_location_url": None,
    })

    connection = sqlite3.connect(database_path)
    stock_quantity = connection.execute(
        "SELECT stockQuantity FROM products WHERE id = 'product-1'"
    ).fetchone()[0]
    saved_order = connection.execute(
        "SELECT id, order_number, status FROM orders WHERE id = 'order-1'"
    ).fetchone()
    movement = connection.execute(
        "SELECT movement_type, quantity, previous_quantity, new_quantity FROM inventory_movements"
    ).fetchone()
    history = connection.execute(
        "SELECT status FROM order_status_history WHERE order_id = 'order-1'"
    ).fetchone()
    connection.close()

    assert order["id"] == "order-1"
    assert saved_order == ("order-1", 1, "pending")
    assert stock_quantity == 1
    assert movement == ("sale", 2, 3, 1)
    assert history == ("pending",)
