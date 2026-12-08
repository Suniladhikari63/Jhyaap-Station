"""
Update rider password
"""
import sys
from getpass import getpass
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

import bcrypt
from app.db.supabase_client import get_supabase_client


def update_rider_password(phone_number, new_password):
    """Update rider password in Supabase"""
    supabase = get_supabase_client()

    # Get existing rider
    result = supabase.table("rider_credentials").select("*").eq("phone_number", phone_number).execute()

    if not result.data:
        print(f'Rider with phone {phone_number} not found')
        return

    # Update password
    password_hash = bcrypt.hashpw(new_password.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')

    supabase.table("rider_credentials").update({"password_hash": password_hash}).eq("phone_number", phone_number).execute()

    print(f'Updated password for rider {phone_number}')


if __name__ == "__main__":
    phone = input("Rider phone number: ").strip()
    password = getpass("New rider password: ")
    password_confirmation = getpass("Confirm new rider password: ")

    if not phone or not password:
        raise SystemExit("Phone number and password are required.")
    if password != password_confirmation:
        raise SystemExit("Passwords do not match.")

    update_rider_password(phone, password)
