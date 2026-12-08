import pytest

from app.core.phone import normalize_nepal_phone
from app.models.auth import RiderLogin
from app.models.rider import RiderCreate
from app.db import database


@pytest.mark.parametrize(
    "phone_number",
    [
        "9811223344",
        "+977 9811223344",
        "977-9811223344",
        "09811223344",
    ],
)
def test_rider_phone_formats_normalize_to_national_number(phone_number):
    assert normalize_nepal_phone(phone_number) == "9811223344"


def test_rider_login_model_normalizes_phone_number():
    assert RiderLogin(phone_number="+977 9811223344", password="secret").phone_number == "9811223344"


def test_rider_creation_model_normalizes_phone_number():
    rider = RiderCreate(
        phone_number="09811223344",
        password="secret",
        vehicle_number="BA 1 PA 1234",
    )
    assert rider.phone_number == "9811223344"


def test_phone_normalization_rejects_non_nepal_mobile_number():
    with pytest.raises(ValueError):
        normalize_nepal_phone("1234567890")


def test_rider_persistence_failure_is_not_reported_as_success(monkeypatch):
    class FailedCursor:
        def execute(self, *_args):
            raise RuntimeError("database unavailable")

        def close(self):
            pass

    class FailedConnection:
        rolled_back = False

        def rollback(self):
            self.rolled_back = True

        def close(self):
            pass

    connection = FailedConnection()
    monkeypatch.setattr(database, "get_connection", lambda: connection)
    monkeypatch.setattr(database, "get_cursor", lambda _connection: FailedCursor())
    monkeypatch.setattr(database, "is_postgres", lambda _connection: True)

    with pytest.raises(RuntimeError, match="Could not save rider credentials"):
        database.save_rider({})

    assert connection.rolled_back
