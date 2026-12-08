import math
from decimal import Decimal, ROUND_HALF_UP

import httpx

from app.core.config import settings

STORE_LATITUDE = 27.7074359
STORE_LONGITUDE = 85.2853747
BASE_DELIVERY_FEE = 100.0
PER_KM_DELIVERY_FEE = 30.0


class RoutingServiceError(Exception):
    pass


def round_delivery_distance_km(distance_km: float) -> float:
    return float(Decimal(str(distance_km)).quantize(Decimal("0.1"), rounding=ROUND_HALF_UP))


def calculate_delivery_fee(distance_km: float) -> float:
    rounded_distance_km = round_delivery_distance_km(distance_km)
    return max(BASE_DELIVERY_FEE, rounded_distance_km * PER_KM_DELIVERY_FEE)


def calculate_road_distance_km(latitude: float, longitude: float) -> float:
    base_url = settings.ROUTING_API_URL.rstrip("/")
    route_url = (
        f"{base_url}/route/v1/driving/"
        f"{STORE_LONGITUDE},{STORE_LATITUDE};{longitude},{latitude}"
    )
    try:
        with httpx.Client(timeout=8.0) as client:
            response = client.get(route_url, params={"overview": "false"})
            response.raise_for_status()
            route_data = response.json()
    except (httpx.HTTPError, ValueError) as error:
        raise RoutingServiceError("The road-routing service is unavailable.") from error

    if not isinstance(route_data, dict):
        raise RoutingServiceError("The road-routing service returned an invalid response.")
    routes = route_data.get("routes")
    if route_data.get("code") != "Ok" or not routes:
        raise RoutingServiceError("No driving route is available for this delivery location.")
    try:
        distance_meters = float(routes[0]["distance"])
    except (KeyError, TypeError, ValueError, IndexError) as error:
        raise RoutingServiceError("The road-routing service returned an invalid route.") from error
    if not math.isfinite(distance_meters) or distance_meters < 0:
        raise RoutingServiceError("The road-routing service returned an invalid route.")
    return distance_meters / 1000
