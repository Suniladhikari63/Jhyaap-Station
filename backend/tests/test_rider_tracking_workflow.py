from datetime import datetime, timedelta, timezone

import pytest
from fastapi import HTTPException
from pydantic import ValidationError
from starlette.requests import Request

from app.api.v1.endpoints import earnings
from app.api.v1.endpoints import orders
from app.api.v1.endpoints import riders
from app.api.v1.endpoints.tracking import LocationUpdate, is_location_current_for_order
from app.models.order import OrderUpdate, PaymentConfirmation
from app.models.rider import RiderUpdate
import app.db.database as database


def make_request() -> Request:
    return Request(
        {
            "type": "http",
            "http_version": "1.1",
            "method": "POST",
            "scheme": "http",
            "path": "/test",
            "raw_path": b"/test",
            "query_string": b"",
            "headers": [],
            "server": ("test", 80),
            "client": ("test", 1234),
            "root_path": "",
        }
    )


def test_location_update_validates_coordinates_and_status():
    location = LocationUpdate(lat=27.7, lng=85.3, status="driving").normalized()

    assert location["lat"] == 27.7
    assert location["lng"] == 85.3
    assert location["status"] == "driving"

    with pytest.raises(ValidationError):
        LocationUpdate(lat=91, lng=85)
    with pytest.raises(ValidationError):
        LocationUpdate(lat=27, lng=85, status="simulated")


def test_tracking_location_must_be_newer_than_current_assignment():
    now = datetime.now(timezone.utc)
    current = {"updated_at": now.isoformat()}
    stale = {"updated_at": (now - timedelta(seconds=5)).isoformat()}

    assert is_location_current_for_order(current, now - timedelta(seconds=1))
    assert not is_location_current_for_order(stale, now)
    assert not is_location_current_for_order(current, None)


def test_rider_collection_is_reported_for_review(monkeypatch):
    captured = {}
    order = {
        "id": "order-1",
        "customer_id": "customer-1",
        "rider_id": "rider-1",
        "status": "picked_up",
        "total": 100,
        "payment_status": "pending",
        "delivery_fee": 100,
        "items": [],
    }

    monkeypatch.setattr(orders, "fetch_order_by_id", lambda _: dict(order))
    monkeypatch.setattr(
        orders,
        "save_order",
        lambda value, payment_record=None: captured.update(
            order=value.copy(),
            payment=payment_record,
        ),
    )
    monkeypatch.setattr(orders, "create_notification", lambda **_: None)
    monkeypatch.setattr(database, "save_earning", lambda value: value)

    result = orders.rider_deliver_order(
        make_request(),
        "rider-1",
        "order-1",
        PaymentConfirmation(cash_amount=100),
        {"id": "rider-1"},
    )

    assert result["success"]
    assert captured["order"]["payment_status"] == "under_review"
    assert captured["payment"]["status"] == "reported"
    assert captured["payment"]["paid_at"] is None
    assert captured["payment"]["rider_id"] == "rider-1"
    assert captured["payment"]["tip_amount"] == 0


def test_rider_tip_is_saved_with_authenticated_rider(monkeypatch):
    captured = {}
    order = {
        "id": "order-1",
        "customer_id": "customer-1",
        "rider_id": "rider-1",
        "status": "picked_up",
        "total": 100,
        "payment_status": "pending",
        "delivery_fee": 100,
        "items": [],
    }

    monkeypatch.setattr(orders, "fetch_order_by_id", lambda _: dict(order))
    monkeypatch.setattr(
        orders,
        "save_order",
        lambda value, payment_record=None: captured.update(payment=payment_record),
    )
    monkeypatch.setattr(orders, "create_notification", lambda **_: None)
    monkeypatch.setattr(database, "save_earning", lambda value: value)

    result = orders.rider_deliver_order(
        make_request(),
        "rider-1",
        "order-1",
        PaymentConfirmation(cash_amount=100, tip_amount=25),
        {"id": "rider-1"},
    )

    assert result["success"]
    assert captured["payment"]["rider_id"] == "rider-1"
    assert captured["payment"]["tip_amount"] == 25


def test_admin_can_clear_rider_assignment(monkeypatch):
    saved = {}
    order = {
        "id": "order-1",
        "rider_id": "rider-1",
        "status": "accepted",
        "items": [],
        "total": 100,
        "payment_status": "pending",
    }

    monkeypatch.setattr(orders, "fetch_order_by_id", lambda _: dict(order))
    monkeypatch.setattr(orders, "update_order_status", lambda *_: True)
    monkeypatch.setattr(orders, "save_order", lambda value, **_: saved.update(value))
    monkeypatch.setattr(orders, "record_admin_audit", lambda *_: None)

    orders.update_order(
        make_request(),
        "order-1",
        OrderUpdate(status="pending", rider_id=None),
        {"id": "admin-1"},
    )

    assert saved["status"] == "pending"
    assert saved["rider_id"] is None


def test_rider_tips_are_scoped_to_authenticated_rider_and_dates(monkeypatch):
    class Cursor:
        description = [("total",), ("entries",)]

        def execute(self, query, params):
            self.query = query
            self.params = params

        def fetchone(self):
            return (25, 1)

        def close(self):
            pass

    class Connection:
        def __init__(self):
            self.cursor_instance = Cursor()

        def cursor(self):
            return self.cursor_instance

        def close(self):
            pass

    connection = Connection()
    monkeypatch.setattr(database, "get_connection", lambda: connection)
    monkeypatch.setattr(database, "is_postgres", lambda _: False)

    result = earnings.get_rider_tips(
        make_request(),
        datetime(2026, 11, 24, tzinfo=timezone.utc),
        datetime(2026, 11, 25, tzinfo=timezone.utc),
        {"id": "rider-1"},
    )

    assert result == {"rider_id": "rider-1", "total": 25, "entries": 1}
    assert connection.cursor_instance.params == (
        "rider-1",
        "2026-11-24T00:00:00+00:00",
        "2026-11-25T00:00:00+00:00",
    )


def test_admin_can_change_rider_dispatch_availability(monkeypatch):
    saved = {}
    rider = {
        "id": "rider-1",
        "phone_number": "9841234567",
        "password_hash": "hashed",
        "name": "Rider One",
        "vehicle_type": "bike",
        "vehicle_number": "BA1PA1234",
        "status": "active",
        "is_available": True,
        "total_earnings": 0,
    }

    monkeypatch.setattr(riders, "fetch_rider_by_id", lambda _: dict(rider))
    monkeypatch.setattr(riders, "save_rider", lambda value: saved.update(value) or value)

    riders.update_rider(
        make_request(),
        "rider-1",
        RiderUpdate(is_available=False),
        {"id": "admin-1"},
    )

    assert saved["is_available"] is False


def test_admin_can_update_rider_phone_and_vehicle_number(monkeypatch):
    saved = {}
    rider = {
        "id": "rider-1",
        "phone_number": "9841234567",
        "password_hash": "hashed",
        "name": "Rider One",
        "vehicle_type": "bike",
        "vehicle_number": None,
        "status": "active",
        "is_available": True,
        "is_admin": False,
        "total_earnings": 0,
    }

    monkeypatch.setattr(riders, "fetch_rider_by_id", lambda _: dict(rider))
    monkeypatch.setattr(riders, "fetch_rider_by_phone", lambda _: None)
    monkeypatch.setattr(riders, "save_rider", lambda value: saved.update(value) or value)

    result = riders.update_rider(
        make_request(),
        "rider-1",
        RiderUpdate(phone_number="9811223345", vehicle_number="ba 1 pa 1234"),
        {"id": "admin-1"},
    )

    assert saved["phone_number"] == "9811223345"
    assert saved["vehicle_number"] == "BA 1 PA 1234"
    assert result["phone_number"] == "9811223345"


def test_admin_cannot_assign_a_phone_number_to_another_rider(monkeypatch):
    rider = {"id": "rider-1", "phone_number": "9841234567"}
    other_rider = {"id": "rider-2", "phone_number": "9811223345"}

    monkeypatch.setattr(riders, "fetch_rider_by_id", lambda _: dict(rider))
    monkeypatch.setattr(riders, "fetch_rider_by_phone", lambda _: dict(other_rider))

    with pytest.raises(HTTPException) as error:
        riders.update_rider(
            make_request(),
            "rider-1",
            RiderUpdate(phone_number="9811223345"),
            {"id": "admin-1"},
        )

    assert error.value.status_code == 400


def test_admin_delete_archives_rider_when_history_is_referenced(monkeypatch):
    saved = {}
    rider = {
        "id": "rider-1",
        "phone_number": "9841234567",
        "password_hash": "hashed",
        "name": "Rider One",
        "vehicle_type": "bike",
        "vehicle_number": None,
        "status": "active",
        "is_available": True,
        "is_admin": False,
        "total_earnings": 0,
    }

    def reject_delete(_):
        raise database.RiderHasHistoryError("linked history")

    monkeypatch.setattr(
        riders,
        "delete_rider",
        reject_delete,
    )
    monkeypatch.setattr(riders, "fetch_rider_by_id", lambda _: dict(rider))
    monkeypatch.setattr(riders, "save_rider", lambda value: saved.update(value) or value)

    result = riders.delete_rider_endpoint(
        make_request(),
        "rider-1",
        {"id": "admin-1"},
    )

    assert result["success"]
    assert result["archived"]
    assert saved["status"] == "inactive"
    assert saved["is_available"] is False


def test_save_rider_updates_vehicle_number_by_id(monkeypatch):
    class Cursor:
        rowcount = 1

        def execute(self, query, parameters):
            self.query = query
            self.parameters = parameters

        def close(self):
            pass

    class Connection:
        def commit(self):
            pass

        def rollback(self):
            pass

        def close(self):
            pass

    cursor = Cursor()
    monkeypatch.setattr(database, "get_connection", Connection)
    monkeypatch.setattr(database, "get_cursor", lambda _: cursor)
    monkeypatch.setattr(database, "is_postgres", lambda _: True)
    rider = {
        "id": "rider-1",
        "phone_number": "9841234567",
        "password_hash": "hashed",
        "name": "Rider One",
        "vehicle_type": "bike",
        "vehicle_number": "BA 1 PA 1234",
        "status": "active",
        "is_admin": False,
        "is_available": True,
        "total_earnings": 0,
    }

    assert database.save_rider(rider) == rider
    assert "UPDATE rider_credentials SET" in cursor.query
    assert "vehicle_number = %(vehicle_number)s" in cursor.query
    assert cursor.parameters["vehicle_number"] == "BA 1 PA 1234"


def test_create_rider_saves_vehicle_number(monkeypatch):
    class Cursor:
        def __init__(self):
            self.rowcount = 0
            self.queries = []

        def execute(self, query, parameters):
            self.queries.append((query, parameters))
            self.rowcount = 1 if query.lstrip().startswith("INSERT") else 0

        def close(self):
            pass

    class Connection:
        def commit(self):
            pass

        def rollback(self):
            pass

        def close(self):
            pass

    cursor = Cursor()
    monkeypatch.setattr(database, "get_connection", Connection)
    monkeypatch.setattr(database, "get_cursor", lambda _: cursor)
    monkeypatch.setattr(database, "is_postgres", lambda _: True)
    rider = {
        "id": "rider-1",
        "phone_number": "9841234567",
        "password_hash": "hashed",
        "name": "Rider One",
        "vehicle_type": "bike",
        "vehicle_number": "BA 1 PA 1234",
        "status": "active",
        "is_admin": False,
        "is_available": True,
        "total_earnings": 0,
    }

    database.save_rider(rider)

    insert_query, insert_parameters = cursor.queries[1]
    assert "vehicle_number" in insert_query
    assert insert_parameters["vehicle_number"] == "BA 1 PA 1234"


def test_delivery_cannot_be_completed_before_pickup(monkeypatch):
    order = {
        "id": "order-1",
        "customer_id": "customer-1",
        "rider_id": "rider-1",
        "status": "accepted",
        "total": 100,
        "items": [],
    }
    monkeypatch.setattr(orders, "fetch_order_by_id", lambda _: dict(order))

    with pytest.raises(HTTPException) as error:
        orders.rider_deliver_order(
            make_request(),
            "rider-1",
            "order-1",
            PaymentConfirmation(cash_amount=100),
            {"id": "rider-1"},
        )

    assert error.value.status_code == 400
