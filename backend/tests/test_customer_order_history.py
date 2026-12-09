from fastapi.testclient import TestClient

from app import main
from app.api.v1.endpoints import customers
from app.middleware.auth import get_current_customer


class MemoryCursor:
    def __init__(self, storage):
        self.storage = storage
        self.row = None

    def execute(self, query, params):
        if query.startswith("SELECT payload"):
            self.row = (self.storage[(params[0], params[1])],) if (params[0], params[1]) in self.storage else None
        elif query.startswith("INSERT OR REPLACE"):
            self.storage[(params[0], params[1])] = params[2]

    def fetchone(self):
        return self.row

    def close(self):
        pass


class MemoryConnection:
    def __init__(self, storage):
        self.storage = storage

    def cursor(self):
        return MemoryCursor(self.storage)

    def commit(self):
        pass

    def close(self):
        pass


def test_hidden_order_ids_persist_per_customer(monkeypatch):
    storage = {}
    current_customer = {"customer_id": "customer-one"}
    monkeypatch.setattr(customers, "get_connection", lambda: MemoryConnection(storage))
    monkeypatch.setattr(customers, "is_postgres", lambda _connection: False)
    monkeypatch.setitem(main.app.dependency_overrides, get_current_customer, lambda: current_customer)

    client = TestClient(main.app)
    saved = client.put(
        "/api/v1/customers/me/app-data/hidden_order_ids",
        json={"data": ["order-one", "order-two"]},
    )
    assert saved.status_code == 200
    assert saved.json()["data"] == ["order-one", "order-two"]

    loaded = client.get("/api/v1/customers/me/app-data/hidden_order_ids")
    assert loaded.status_code == 200
    assert loaded.json() == {"data": ["order-one", "order-two"], "exists": True}

    current_customer["customer_id"] = "customer-two"
    other_customer_data = client.get("/api/v1/customers/me/app-data/hidden_order_ids")
    assert other_customer_data.status_code == 200
    assert other_customer_data.json() == {"data": [], "exists": False}
