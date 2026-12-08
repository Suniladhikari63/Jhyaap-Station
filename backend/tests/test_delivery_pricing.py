from app.services.delivery_pricing import calculate_delivery_fee, round_delivery_distance_km


def test_delivery_distance_and_fee_are_rounded_to_one_decimal():
    assert round_delivery_distance_km(6.8) == 6.8
    assert round_delivery_distance_km(6.9) == 6.9
    assert calculate_delivery_fee(6.8) == 204
    assert calculate_delivery_fee(6.9) == 207


def test_delivery_fee_uses_half_up_rounding_and_base_fee():
    assert round_delivery_distance_km(6.85) == 6.9
    assert calculate_delivery_fee(2.31) == 100
