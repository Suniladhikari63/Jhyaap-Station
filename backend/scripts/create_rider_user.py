"""
Create a test rider user for the rider panel
"""
import sys
import uuid
from getpass import getpass
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

import bcrypt
from app.db.supabase_client import get_supabase_client


def create_rider_user(phone_number, password, name="Rider"):
    """Create a rider user in Supabase."""
    supabase = get_supabase_client()

    # Check if rider already exists
    result = supabase.table("rider_credentials").select("*").eq("phone_number", phone_number).execute()

    if result.data:
        print(f'Rider with phone {phone_number} already exists')
        for rider in result.data:
            print(f'  - {rider.get("phone_number")} ({rider.get("name")})')
        return

    # Create new rider
    rider_id = str(uuid.uuid4())
    password_hash = bcrypt.hashpw(password.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')

    new_rider = {
        "id": rider_id,
        "phone_number": phone_number,
        "password_hash": password_hash,
        "name": name,
        "vehicle_type": "motorcycle",
        "vehicle_number": "TEST001",
        "status": "active",
        "is_available": True,
        "is_admin": False,
        "total_earnings": 0
    }

    result = supabase.table("rider_credentials").insert(new_rider).execute()

    print(f'Created rider user:')
    print(f'  Phone: {phone_number}')
    print(f'  Name: {name}')
    print(f'  ID: {rider_id}')


if __name__ == "__main__":
    phone = input("Rider phone number: ").strip()
    password = getpass("Rider password: ")
    password_confirmation = getpass("Confirm rider password: ")
    name = input("Rider name [Rider]: ").strip() or "Rider"

    if not phone or not password:
        raise SystemExit("Phone number and password are required.")
    if password != password_confirmation:
        raise SystemExit("Passwords do not match.")

    create_rider_user(phone, password, name)
