from app.services import cache
from app.db import database, supabase_client


class FakeRedis:
    def __init__(self):
        self.values = {}

    def get(self, key):
        return self.values.get(key)

    def set(self, key, value, ex=None):
        self.values[key] = value

    def delete(self, *keys):
        for key in keys:
            self.values.pop(key, None)

    def scan_iter(self, match):
        prefix = match.rstrip("*")
        return iter(key for key in self.values if key.startswith(prefix))


def test_cache_json_round_trip(monkeypatch):
    fake = FakeRedis()
    monkeypatch.setattr(cache, "get_sync_redis", lambda: fake)

    assert cache.set_json("test:key", {"items": [1, 2]}, ttl_seconds=30)
    assert cache.get_json("test:key") == {"items": [1, 2]}


def test_cache_delete_pattern(monkeypatch):
    fake = FakeRedis()
    fake.values = {"products:list:a": "{}", "products:list:b": "{}", "products:item:a": "{}"}
    monkeypatch.setattr(cache, "get_sync_redis", lambda: fake)

    assert cache.delete_pattern("products:list:*")
    assert fake.values == {"products:item:a": "{}"}


def test_product_list_cache_hit(monkeypatch):
    cached_products = [{"id": "cached-product", "name": "Cached"}]
    monkeypatch.setattr(database, "get_json", lambda key: cached_products)

    def unexpected_supabase():
        raise AssertionError("Supabase should not be called on a cache hit")

    monkeypatch.setattr(supabase_client, "get_supabase_client", unexpected_supabase)

    assert database.fetch_all_products() == cached_products


def test_product_cache_is_invalidated(monkeypatch):
    deleted = []
    patterns = []
    monkeypatch.setattr(database, "delete", deleted.append)
    monkeypatch.setattr(database, "delete_pattern", patterns.append)

    database.invalidate_product_cache("product-1")

    assert deleted == ["products:item:product-1"]
    assert patterns == ["products:list:*"]
