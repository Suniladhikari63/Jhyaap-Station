import sqlite3
import psycopg2
from psycopg2.extras import RealDictCursor
import json
import os
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import List, Dict, Any, Optional
from app.core.config import settings
from app.services.cache import delete, delete_pattern, get_json, set_json

DB_DIR = Path("data")
DB_PATH = DB_DIR / "jhyaap.db"

def get_connection():
    """Return a connection to the configured Supabase PostgreSQL database."""
    use_postgres = getattr(settings, 'USE_POSTGRESQL', False)

    if not use_postgres:
        raise RuntimeError("Supabase PostgreSQL is required. Set USE_POSTGRESQL=true; local SQLite persistence is disabled.")

    db_url = settings.DATABASE_URL
    if not db_url or not db_url.startswith(("postgresql://", "postgres://")):
        raise RuntimeError("DATABASE_URL must be a PostgreSQL connection string for Supabase.")
    if db_url.startswith("postgres://"):
        db_url = db_url.replace("postgres://", "postgresql://", 1)

    timeout = getattr(settings, 'DB_CONNECTION_TIMEOUT', 10)
    separator = '&' if '?' in db_url else '?'
    db_url += f'{separator}target_session_attrs=read-write'
    try:
        conn = psycopg2.connect(
            db_url,
            connect_timeout=timeout,
            sslmode='require',
            options="-c statement_timeout=60000"
        )
    except Exception as exc:
        raise RuntimeError("Supabase PostgreSQL connection failed; refusing to use local storage.") from exc
    print("Supabase PostgreSQL connection successful")
    return conn

def is_postgres(conn) -> bool:
    """Returns True if the connection is a PostgreSQL connection."""
    return not hasattr(conn, "row_factory")

def get_cursor(conn):
    """Return cursor with dict-like row properties."""
    if is_postgres(conn):
        return conn.cursor(cursor_factory=RealDictCursor)
    else:
        return conn.cursor()


def _deserialize_order_items(value):
    if value is None:
        return []
    if isinstance(value, list):
        return value
    if isinstance(value, str):
        items = json.loads(value)
        if isinstance(items, list):
            return items
    raise ValueError("Stored order items must be a JSON array.")

def init_db():
    """Initialize database tables and seed if empty."""
    conn = get_connection()
    cursor = get_cursor(conn)
    
    try:
        if is_postgres(conn):
            # PostgreSQL Table structure for products
            cursor.execute("""
            CREATE TABLE IF NOT EXISTS products (
                id VARCHAR PRIMARY KEY,
                name VARCHAR NOT NULL,
                brand VARCHAR,
                category VARCHAR,
                subcategory VARCHAR,
                price DOUBLE PRECISION NOT NULL,
                originalPrice DOUBLE PRECISION,
                volume VARCHAR,
                abv VARCHAR,
                image TEXT,
                rating DOUBLE PRECISION,
                reviews INTEGER,
                inStock INTEGER DEFAULT 1,
                stockQuantity INTEGER DEFAULT NULL,
                badge VARCHAR,
                description TEXT,
                tags TEXT
            )
            """)
            
# Rider credentials table
            cursor.execute("""
            CREATE TABLE IF NOT EXISTS rider_credentials (
                id VARCHAR PRIMARY KEY,
                phone_number VARCHAR(20) UNIQUE NOT NULL,
                password_hash VARCHAR(255) NOT NULL,
                name VARCHAR(255),
                vehicle_type VARCHAR(50),
                vehicle_number VARCHAR(50),
                status VARCHAR(20) DEFAULT 'active',
                is_available BOOLEAN DEFAULT TRUE,
                is_admin BOOLEAN DEFAULT FALSE,
                total_earnings DOUBLE PRECISION DEFAULT 0,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
            """)
            cursor.execute("""
                ALTER TABLE rider_credentials
                ADD COLUMN IF NOT EXISTS is_available BOOLEAN DEFAULT TRUE
            """)
            

            
            # Orders table
            cursor.execute("""
            CREATE TABLE IF NOT EXISTS orders (
                id VARCHAR PRIMARY KEY,
                idempotency_key VARCHAR(120) UNIQUE,
                order_number INTEGER,
                customer_id VARCHAR,
                rider_id VARCHAR,
                status VARCHAR(50) NOT NULL,
                items JSONB NOT NULL,
                subtotal DOUBLE PRECISION NOT NULL,
                delivery_fee DOUBLE PRECISION NOT NULL,
                tax DOUBLE PRECISION NOT NULL,
                total DOUBLE PRECISION NOT NULL,
                delivery_address TEXT NOT NULL,
                delivery_notes TEXT,
                payment_method VARCHAR(20) DEFAULT 'cod',
                delivery_fee_payment_method VARCHAR(20),
                payment_status VARCHAR(50) DEFAULT 'pending',
                remaining_due DOUBLE PRECISION,
                coupon_code VARCHAR(20),
                discount_amount DOUBLE PRECISION DEFAULT 0,
                payment_screenshot TEXT,
                customer_phone VARCHAR(20),
                alternative_phone VARCHAR(20),
                delivery_location_url TEXT,
                customer_name VARCHAR(120),
                source VARCHAR(24) DEFAULT 'website',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (rider_id) REFERENCES rider_credentials(id)
            )
            """)
            cursor.execute("""
            CREATE TABLE IF NOT EXISTS order_status_history (
                id VARCHAR PRIMARY KEY,
                order_id VARCHAR NOT NULL,
                status VARCHAR(50) NOT NULL,
                changed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                changed_by VARCHAR
            )
            """)
            # Customer delivery ratings
            cursor.execute("""
            CREATE TABLE IF NOT EXISTS delivery_ratings (
                order_id VARCHAR PRIMARY KEY,
                customer_id VARCHAR NOT NULL,
                rider_id VARCHAR,
                rating INTEGER NOT NULL,
                review TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
            """)
                        # Rider earnings table
            cursor.execute("""
            CREATE TABLE IF NOT EXISTS rider_earnings (
                id VARCHAR PRIMARY KEY,
                rider_id VARCHAR NOT NULL,
                order_id VARCHAR NOT NULL,
                delivery_fee DOUBLE PRECISION NOT NULL,
                earned_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (rider_id) REFERENCES rider_credentials(id)
            )
            """)
            
            # Customers table
            cursor.execute("""
            CREATE TABLE IF NOT EXISTS customers (
                id VARCHAR PRIMARY KEY,
                name VARCHAR(100) NOT NULL,
                phone_number VARCHAR(20) UNIQUE NOT NULL,
                email VARCHAR(255),
                password_hash TEXT NOT NULL,
                address TEXT,
                is_active BOOLEAN DEFAULT true,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
            """)
            cursor.execute("""
            CREATE TABLE IF NOT EXISTS customer_loyalty_accounts (
                customer_id VARCHAR PRIMARY KEY REFERENCES customers(id) ON DELETE CASCADE,
                points INTEGER NOT NULL DEFAULT 0 CHECK (points >= 0),
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
            """)
            cursor.execute("""
            CREATE TABLE IF NOT EXISTS customer_loyalty_transactions (
                id VARCHAR PRIMARY KEY,
                customer_id VARCHAR NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
                order_id VARCHAR NOT NULL,
                transaction_type VARCHAR(20) NOT NULL,
                points INTEGER NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                UNIQUE(customer_id, order_id, transaction_type)
            )
            """)
            
            # Customer addresses table
            cursor.execute("""
            CREATE TABLE IF NOT EXISTS customer_addresses (
                id VARCHAR PRIMARY KEY,
                customer_id VARCHAR NOT NULL,
                street TEXT NOT NULL,
                landmark TEXT,
                city VARCHAR(100) NOT NULL,
                postal_code VARCHAR(20),
                is_default BOOLEAN DEFAULT false,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE
            )
            """)

            cursor.execute("""
            CREATE TABLE IF NOT EXISTS customer_app_data (
                customer_id VARCHAR NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
                data_key VARCHAR(40) NOT NULL,
                payload TEXT NOT NULL,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY (customer_id, data_key)
            )
            """)

            cursor.execute("""
            CREATE TABLE IF NOT EXISTS app_configs (
                config_key VARCHAR(80) PRIMARY KEY,
                payload TEXT NOT NULL,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
            """)

            cursor.execute("""
            CREATE TABLE IF NOT EXISTS inventory_movements (
                id VARCHAR PRIMARY KEY,
                product_id VARCHAR REFERENCES products(id) ON DELETE SET NULL,
                product_name VARCHAR NOT NULL,
                movement_type VARCHAR(20) NOT NULL,
                quantity INTEGER NOT NULL CHECK (quantity > 0),
                previous_quantity INTEGER NOT NULL CHECK (previous_quantity >= 0),
                new_quantity INTEGER NOT NULL CHECK (new_quantity >= 0),
                reason TEXT,
                reference_id VARCHAR,
                created_by VARCHAR,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
            """)
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_inventory_movements_product_created ON inventory_movements(product_id, created_at DESC)")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_inventory_movements_created ON inventory_movements(created_at DESC)")
            
            # OTP codes table
            cursor.execute("""
            CREATE TABLE IF NOT EXISTS otp_codes (
                id VARCHAR PRIMARY KEY,
                phone_number VARCHAR(20) NOT NULL,
                otp_code VARCHAR(6) NOT NULL,
                expires_at TIMESTAMP NOT NULL,
                is_used BOOLEAN DEFAULT false,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
            """)
            
            # Coupons table
            cursor.execute("""
            CREATE TABLE IF NOT EXISTS coupons (
                id VARCHAR PRIMARY KEY,
                code VARCHAR(20) UNIQUE NOT NULL,
                description TEXT,
                coupon_type VARCHAR(20) NOT NULL,
                value DOUBLE PRECISION NOT NULL,
                minimum_order_amount DOUBLE PRECISION DEFAULT 0,
                max_discount_amount DOUBLE PRECISION,
                usage_limit INTEGER,
                usage_count INTEGER DEFAULT 0,
                valid_from TIMESTAMP NOT NULL,
                valid_until TIMESTAMP NOT NULL,
                is_active BOOLEAN DEFAULT true,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
            """)
            
            # Banners table
            cursor.execute("""
            CREATE TABLE IF NOT EXISTS banners (
                id VARCHAR PRIMARY KEY,
                title VARCHAR(100) NOT NULL,
                subtitle VARCHAR(200),
                image_url TEXT NOT NULL,
                cta_text VARCHAR(50),
                cta_link TEXT,
                tag VARCHAR(20),
                is_active BOOLEAN DEFAULT true,
                display_order INTEGER DEFAULT 0,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
            """)
            
            # Categories table
            cursor.execute("""
            CREATE TABLE IF NOT EXISTS categories (
                id VARCHAR PRIMARY KEY,
                name VARCHAR(50) NOT NULL,
                description VARCHAR(200),
                image_url TEXT,
                parent_id VARCHAR,
                is_active BOOLEAN DEFAULT true,
                display_order INTEGER DEFAULT 0,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
            """)
            
            # Notifications table
            cursor.execute("""
            CREATE TABLE IF NOT EXISTS notifications (
                id VARCHAR PRIMARY KEY,
                customer_id VARCHAR NOT NULL,
                title VARCHAR(200) NOT NULL,
                message TEXT NOT NULL,
                notification_type VARCHAR(20) NOT NULL,
                order_id VARCHAR,
                coupon_code VARCHAR(20),
                action_link TEXT,
                is_read BOOLEAN DEFAULT false,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE
            )
            """)
            
            # Admin users table
            cursor.execute("""
            CREATE TABLE IF NOT EXISTS admin_users (
                id VARCHAR PRIMARY KEY,
                email VARCHAR(255) UNIQUE NOT NULL,
                password_hash VARCHAR(255) NOT NULL,
                name VARCHAR(255) NOT NULL,
                role VARCHAR(50) DEFAULT 'admin',
                is_active BOOLEAN DEFAULT true,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
            """)
            
            # Create indexes for performance
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_rider_credentials_phone ON rider_credentials(phone_number)")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_orders_rider_id ON orders(rider_id)")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status)")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders(created_at)")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_rider_earnings_rider_id ON rider_earnings(rider_id)")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_rider_earnings_earned_at ON rider_earnings(earned_at)")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_customers_phone_number ON customers(phone_number)")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_customers_email ON customers(email)")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_customer_addresses_customer_id ON customer_addresses(customer_id)")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_otp_codes_phone_expires ON otp_codes(phone_number, expires_at)")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_coupons_code ON coupons(code)")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_coupons_active ON coupons(is_active)")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_banners_active ON banners(is_active)")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_banners_order ON banners(display_order)")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_categories_active ON categories(is_active)")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_categories_order ON categories(display_order)")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_notifications_customer_id ON notifications(customer_id)")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_notifications_is_read ON notifications(is_read)")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_notifications_created_at ON notifications(created_at)")
            
        else:
            # SQLite Table structure for products
            cursor.execute("""
            CREATE TABLE IF NOT EXISTS products (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                brand TEXT,
                category TEXT,
                subcategory TEXT,
                price REAL NOT NULL,
                originalPrice REAL,
                volume TEXT,
                abv TEXT,
                image TEXT,
                rating REAL,
                reviews INTEGER,
                inStock INTEGER DEFAULT 1,
                stockQuantity INTEGER DEFAULT NULL,
                badge TEXT,
                description TEXT,
                tags TEXT
            )
            """)
            
# Rider credentials table (SQLite)
            cursor.execute("""
            CREATE TABLE IF NOT EXISTS rider_credentials (
                id TEXT PRIMARY KEY,
                phone_number TEXT UNIQUE NOT NULL,
                password_hash TEXT NOT NULL,
                name TEXT,
                vehicle_type TEXT,
                vehicle_number TEXT,
                status TEXT DEFAULT 'active',
                is_available INTEGER DEFAULT 1,
                is_admin INTEGER DEFAULT 0,
                total_earnings REAL DEFAULT 0,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
            """)
            

            
            # Orders table (SQLite)
            cursor.execute("""
            CREATE TABLE IF NOT EXISTS orders (
                id TEXT PRIMARY KEY,
                idempotency_key TEXT UNIQUE,
                order_number INTEGER,
                customer_id TEXT,
                rider_id TEXT,
                status TEXT NOT NULL,
                items TEXT NOT NULL,
                subtotal REAL NOT NULL,
                delivery_fee REAL NOT NULL,
                tax REAL NOT NULL,
                total REAL NOT NULL,
                delivery_address TEXT NOT NULL,
                delivery_notes TEXT,
                payment_method TEXT DEFAULT 'cod',
                delivery_fee_payment_method TEXT,
                payment_status TEXT DEFAULT 'pending',
                remaining_due REAL,
                coupon_code TEXT,
                discount_amount REAL DEFAULT 0,
                payment_screenshot TEXT,
                customer_phone TEXT,
                alternative_phone TEXT,
                delivery_location_url TEXT,
                customer_name TEXT,
                source TEXT DEFAULT 'website',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (rider_id) REFERENCES rider_credentials(id)
            )
            """)
            cursor.execute("""
            CREATE TABLE IF NOT EXISTS order_status_history (
                id TEXT PRIMARY KEY,
                order_id TEXT NOT NULL,
                status TEXT NOT NULL,
                changed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                changed_by TEXT
            )
            """)
            # Customer delivery ratings
            cursor.execute("""
            CREATE TABLE IF NOT EXISTS delivery_ratings (
                order_id VARCHAR PRIMARY KEY,
                customer_id VARCHAR NOT NULL,
                rider_id VARCHAR,
                rating INTEGER NOT NULL,
                review TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
            """)

                        # Rider earnings table (SQLite)
            cursor.execute("""
            CREATE TABLE IF NOT EXISTS rider_earnings (
                id TEXT PRIMARY KEY,
                rider_id TEXT NOT NULL,
                order_id TEXT NOT NULL,
                delivery_fee REAL NOT NULL,
                earned_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (rider_id) REFERENCES rider_credentials(id)
            )
            """)
            
            # Customers table (SQLite)
            cursor.execute("""
            CREATE TABLE IF NOT EXISTS customers (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                phone_number TEXT UNIQUE NOT NULL,
                email TEXT,
                password_hash TEXT NOT NULL,
                address TEXT,
                is_active INTEGER DEFAULT 1,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
            """)
            cursor.execute("""
            CREATE TABLE IF NOT EXISTS customer_loyalty_accounts (
                customer_id TEXT PRIMARY KEY REFERENCES customers(id) ON DELETE CASCADE,
                points INTEGER NOT NULL DEFAULT 0 CHECK (points >= 0),
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
            """)
            cursor.execute("""
            CREATE TABLE IF NOT EXISTS customer_loyalty_transactions (
                id TEXT PRIMARY KEY,
                customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
                order_id TEXT NOT NULL,
                transaction_type TEXT NOT NULL,
                points INTEGER NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                UNIQUE(customer_id, order_id, transaction_type)
            )
            """)
            
            # Customer addresses table (SQLite)
            cursor.execute("""
            CREATE TABLE IF NOT EXISTS customer_addresses (
                id TEXT PRIMARY KEY,
                customer_id TEXT NOT NULL,
                street TEXT NOT NULL,
                landmark TEXT,
                city TEXT NOT NULL,
                postal_code TEXT,
                is_default INTEGER DEFAULT 0,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE
            )
            """)

            cursor.execute("""
            CREATE TABLE IF NOT EXISTS customer_app_data (
                customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
                data_key TEXT NOT NULL,
                payload TEXT NOT NULL,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY (customer_id, data_key)
            )
            """)

            cursor.execute("""
            CREATE TABLE IF NOT EXISTS app_configs (
                config_key TEXT PRIMARY KEY,
                payload TEXT NOT NULL,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
            """)

            cursor.execute("""
            CREATE TABLE IF NOT EXISTS inventory_movements (
                id TEXT PRIMARY KEY,
                product_id TEXT REFERENCES products(id) ON DELETE SET NULL,
                product_name TEXT NOT NULL,
                movement_type TEXT NOT NULL,
                quantity INTEGER NOT NULL CHECK (quantity > 0),
                previous_quantity INTEGER NOT NULL CHECK (previous_quantity >= 0),
                new_quantity INTEGER NOT NULL CHECK (new_quantity >= 0),
                reason TEXT,
                reference_id TEXT,
                created_by TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
            """)
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_inventory_movements_product_created ON inventory_movements(product_id, created_at DESC)")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_inventory_movements_created ON inventory_movements(created_at DESC)")
            
            # OTP codes table (SQLite)
            cursor.execute("""
            CREATE TABLE IF NOT EXISTS otp_codes (
                id TEXT PRIMARY KEY,
                phone_number TEXT NOT NULL,
                otp_code TEXT NOT NULL,
                expires_at TIMESTAMP NOT NULL,
                is_used INTEGER DEFAULT 0,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
            """)
            
            # Coupons table (SQLite)
            cursor.execute("""
            CREATE TABLE IF NOT EXISTS coupons (
                id TEXT PRIMARY KEY,
                code TEXT UNIQUE NOT NULL,
                description TEXT,
                coupon_type TEXT NOT NULL,
                value REAL NOT NULL,
                minimum_order_amount REAL DEFAULT 0,
                max_discount_amount REAL,
                usage_limit INTEGER,
                usage_count INTEGER DEFAULT 0,
                valid_from TIMESTAMP NOT NULL,
                valid_until TIMESTAMP NOT NULL,
                is_active INTEGER DEFAULT 1,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
            """)
            
            # Banners table (SQLite)
            cursor.execute("""
            CREATE TABLE IF NOT EXISTS banners (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                subtitle TEXT,
                image_url TEXT NOT NULL,
                cta_text TEXT,
                cta_link TEXT,
                tag TEXT,
                is_active INTEGER DEFAULT 1,
                display_order INTEGER DEFAULT 0,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
            """)
            
            # Categories table (SQLite)
            cursor.execute("""
            CREATE TABLE IF NOT EXISTS categories (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                description TEXT,
                image_url TEXT,
                parent_id TEXT,
                is_active INTEGER DEFAULT 1,
                display_order INTEGER DEFAULT 0,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
            """)
            
            # Notifications table (SQLite)
            cursor.execute("""
            CREATE TABLE IF NOT EXISTS notifications (
                id TEXT PRIMARY KEY,
                customer_id TEXT NOT NULL,
                title TEXT NOT NULL,
                message TEXT NOT NULL,
                notification_type TEXT NOT NULL,
                order_id TEXT,
                coupon_code TEXT,
                action_link TEXT,
                is_read INTEGER DEFAULT 0,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE
            )
            """)
            
            # Admin users table (SQLite)
            cursor.execute("""
            CREATE TABLE IF NOT EXISTS admin_users (
                id TEXT PRIMARY KEY,
                email TEXT UNIQUE NOT NULL,
                password_hash TEXT NOT NULL,
                name TEXT NOT NULL,
                role TEXT DEFAULT 'admin',
                is_active INTEGER DEFAULT 1,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
            """)
            
            # Create indexes for SQLite
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_rider_credentials_phone ON rider_credentials(phone_number)")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_orders_rider_id ON orders(rider_id)")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status)")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders(created_at)")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_rider_earnings_rider_id ON rider_earnings(rider_id)")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_rider_earnings_earned_at ON rider_earnings(earned_at)")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_customers_phone_number ON customers(phone_number)")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_customers_email ON customers(email)")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_customer_addresses_customer_id ON customer_addresses(customer_id)")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_otp_codes_phone_expires ON otp_codes(phone_number, expires_at)")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_coupons_code ON coupons(code)")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_coupons_active ON coupons(is_active)")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_banners_active ON banners(is_active)")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_banners_order ON banners(display_order)")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_categories_active ON categories(is_active)")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_categories_order ON categories(display_order)")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_notifications_customer_id ON notifications(customer_id)")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_notifications_is_read ON notifications(is_read)")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_notifications_created_at ON notifications(created_at)")

        migrate_products_table(cursor, conn)
        migrate_customers_table(cursor, conn)
        migrate_rider_credentials_table(cursor, conn)
        migrate_orders_table(cursor, conn)
        init_admin_operations_tables(cursor, conn)
        init_rider_cod_settlement_tables(cursor, conn)
        init_cod_workflow_tables(cursor, conn)
        conn.commit()
        
    except Exception as e:
        print(f"Error initializing database: {e}")
        conn.rollback()
    finally:
        cursor.close()


def init_admin_operations_tables(cursor, conn):
    """Create persisted admin operations tables for fresh and existing databases."""
    if is_postgres(conn):
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS suppliers (
                id VARCHAR PRIMARY KEY,
                name VARCHAR(160) NOT NULL,
                contact_name VARCHAR(120),
                phone VARCHAR(30),
                email VARCHAR(255),
                address TEXT,
                notes TEXT,
                is_active BOOLEAN NOT NULL DEFAULT TRUE,
                created_by VARCHAR,
                created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
        """)
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS purchase_orders (
                id VARCHAR PRIMARY KEY,
                po_number VARCHAR(40) UNIQUE NOT NULL,
                supplier_id VARCHAR NOT NULL REFERENCES suppliers(id),
                status VARCHAR(20) NOT NULL DEFAULT 'draft',
                items JSONB NOT NULL,
                subtotal NUMERIC(14, 2) NOT NULL DEFAULT 0,
                notes TEXT,
                created_by VARCHAR,
                received_at TIMESTAMP,
                created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
        """)
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS payment_settlements (
                id VARCHAR PRIMARY KEY,
                period_start DATE NOT NULL,
                period_end DATE NOT NULL,
                payment_method VARCHAR(20) NOT NULL,
                amount NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
                reference VARCHAR(120),
                notes TEXT,
                status VARCHAR(20) NOT NULL DEFAULT 'pending',
                created_by VARCHAR,
                created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
        """)
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS finance_entries (
                id VARCHAR PRIMARY KEY,
                entry_type VARCHAR(20) NOT NULL CHECK (entry_type IN ('expense', 'payable', 'receivable')),
                category VARCHAR(100) NOT NULL,
                description VARCHAR(500) NOT NULL,
                amount NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
                due_date DATE,
                reference VARCHAR(120),
                notes TEXT,
                status VARCHAR(20) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'paid', 'cancelled')),
                created_by VARCHAR,
                created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
        """)
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS admin_audit_log (
                id VARCHAR PRIMARY KEY,
                actor_id VARCHAR,
                actor_name VARCHAR(160) NOT NULL,
                action VARCHAR(80) NOT NULL,
                entity_type VARCHAR(80) NOT NULL,
                entity_id VARCHAR,
                details JSONB NOT NULL DEFAULT '{}'::jsonb,
                created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
        """)
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_purchase_orders_created_at ON purchase_orders(created_at DESC)")
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_finance_entries_due_date ON finance_entries(due_date)")
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_admin_audit_log_created_at ON admin_audit_log(created_at DESC)")
    else:
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS suppliers (
                id TEXT PRIMARY KEY, name TEXT NOT NULL, contact_name TEXT, phone TEXT, email TEXT,
                address TEXT, notes TEXT, is_active INTEGER NOT NULL DEFAULT 1, created_by TEXT,
                created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
        """)
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS purchase_orders (
                id TEXT PRIMARY KEY, po_number TEXT UNIQUE NOT NULL, supplier_id TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'draft', items TEXT NOT NULL, subtotal REAL NOT NULL DEFAULT 0,
                notes TEXT, created_by TEXT, received_at TIMESTAMP,
                created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
        """)
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS payment_settlements (
                id TEXT PRIMARY KEY, period_start TEXT NOT NULL, period_end TEXT NOT NULL,
                payment_method TEXT NOT NULL, amount REAL NOT NULL, reference TEXT, notes TEXT,
                status TEXT NOT NULL DEFAULT 'pending', created_by TEXT,
                created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
        """)
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS finance_entries (
                id TEXT PRIMARY KEY, entry_type TEXT NOT NULL, category TEXT NOT NULL,
                description TEXT NOT NULL, amount REAL NOT NULL, due_date TEXT, reference TEXT,
                notes TEXT, status TEXT NOT NULL DEFAULT 'open', created_by TEXT,
                created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
        """)
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS admin_audit_log (
                id TEXT PRIMARY KEY, actor_id TEXT, actor_name TEXT NOT NULL, action TEXT NOT NULL,
                entity_type TEXT NOT NULL, entity_id TEXT, details TEXT NOT NULL DEFAULT '{}',
                created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
        """)
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_purchase_orders_created_at ON purchase_orders(created_at)")
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_finance_entries_due_date ON finance_entries(due_date)")
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_admin_audit_log_created_at ON admin_audit_log(created_at)")


def init_rider_cod_settlement_tables(cursor, conn):
    """Persist rider-reported COD collections and business remittance allocations."""
    if is_postgres(conn):
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS payments (
                id TEXT PRIMARY KEY,
                idempotency_key TEXT UNIQUE,
                order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
                customer_id TEXT,
                amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
                method VARCHAR(30) NOT NULL DEFAULT 'cod',
                status VARCHAR(30) NOT NULL DEFAULT 'pending',
                paid_at TIMESTAMP,
                cash_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
                online_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
                rider_id TEXT REFERENCES rider_credentials(id),
                created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
        """)
        cursor.execute("ALTER TABLE payments ADD COLUMN IF NOT EXISTS idempotency_key TEXT")
        cursor.execute("ALTER TABLE payments ADD COLUMN IF NOT EXISTS cash_amount NUMERIC(14, 2) NOT NULL DEFAULT 0")
        cursor.execute("ALTER TABLE payments ADD COLUMN IF NOT EXISTS online_amount NUMERIC(14, 2) NOT NULL DEFAULT 0")
        cursor.execute("ALTER TABLE payments ADD COLUMN IF NOT EXISTS rider_id TEXT REFERENCES rider_credentials(id)")
        cursor.execute("""
            UPDATE payments
            SET cash_amount = CASE WHEN method IN ('cod', 'cash') THEN amount ELSE cash_amount END,
                online_amount = CASE WHEN method IN ('online', 'qr', 'esewa', 'khalti', 'fonepay') THEN amount ELSE online_amount END
            WHERE cash_amount = 0 AND online_amount = 0
        """)
        cursor.execute("""
            UPDATE payments p
            SET rider_id = o.rider_id
            FROM orders o
            WHERE p.order_id = o.id
              AND p.rider_id IS NULL
              AND o.payment_method = 'cod'
              AND o.status = 'delivered'
              AND p.method IN ('cod', 'online', 'split')
              AND o.rider_id IS NOT NULL
        """)
        cursor.execute("CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_idempotency_key ON payments(idempotency_key) WHERE idempotency_key IS NOT NULL")
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_payments_rider_order ON payments(rider_id, order_id)")
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS rider_cod_settlements (
                id TEXT PRIMARY KEY,
                rider_id TEXT NOT NULL REFERENCES rider_credentials(id),
                settlement_date DATE NOT NULL,
                reference VARCHAR(120),
                notes TEXT,
                status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'void')),
                created_by TEXT,
                created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
        """)
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS rider_cod_settlement_items (
                id TEXT PRIMARY KEY,
                settlement_id TEXT NOT NULL REFERENCES rider_cod_settlements(id) ON DELETE CASCADE,
                order_id TEXT NOT NULL REFERENCES orders(id),
                cash_amount NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (cash_amount >= 0),
                online_amount NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (online_amount >= 0),
                CHECK (cash_amount + online_amount > 0),
                UNIQUE (settlement_id, order_id)
            )
        """)
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_rider_cod_settlements_rider_date ON rider_cod_settlements(rider_id, settlement_date DESC)")
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_rider_cod_settlement_items_order ON rider_cod_settlement_items(order_id)")
    else:
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS payments (
                id TEXT PRIMARY KEY, idempotency_key TEXT UNIQUE,
                order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
                customer_id TEXT, amount REAL NOT NULL DEFAULT 0,
                method TEXT NOT NULL DEFAULT 'cod', status TEXT NOT NULL DEFAULT 'pending',
                paid_at TIMESTAMP, cash_amount REAL NOT NULL DEFAULT 0,
                online_amount REAL NOT NULL DEFAULT 0, rider_id TEXT REFERENCES rider_credentials(id),
                created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
        """)
        cursor.execute("PRAGMA table_info(payments)")
        columns = {row["name"] if isinstance(row, dict) else row[1] for row in cursor.fetchall()}
        for column, definition in (
            ("idempotency_key", "TEXT"),
            ("cash_amount", "REAL NOT NULL DEFAULT 0"),
            ("online_amount", "REAL NOT NULL DEFAULT 0"),
            ("rider_id", "TEXT"),
        ):
            if column not in columns:
                cursor.execute(f"ALTER TABLE payments ADD COLUMN {column} {definition}")
        cursor.execute("""
            UPDATE payments
            SET cash_amount = CASE WHEN method IN ('cod', 'cash') THEN amount ELSE cash_amount END,
                online_amount = CASE WHEN method IN ('online', 'qr', 'esewa', 'khalti', 'fonepay') THEN amount ELSE online_amount END
            WHERE cash_amount = 0 AND online_amount = 0
        """)
        cursor.execute("CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_idempotency_key ON payments(idempotency_key)")
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_payments_rider_order ON payments(rider_id, order_id)")
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS rider_cod_settlements (
                id TEXT PRIMARY KEY, rider_id TEXT NOT NULL REFERENCES rider_credentials(id),
                settlement_date TEXT NOT NULL, reference TEXT, notes TEXT,
                status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'void')),
                created_by TEXT, created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
        """)
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS rider_cod_settlement_items (
                id TEXT PRIMARY KEY,
                settlement_id TEXT NOT NULL REFERENCES rider_cod_settlements(id) ON DELETE CASCADE,
                order_id TEXT NOT NULL REFERENCES orders(id),
                cash_amount REAL NOT NULL DEFAULT 0 CHECK (cash_amount >= 0),
                online_amount REAL NOT NULL DEFAULT 0 CHECK (online_amount >= 0),
                CHECK (cash_amount + online_amount > 0),
                UNIQUE (settlement_id, order_id)
            )
        """)
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_rider_cod_settlements_rider_date ON rider_cod_settlements(rider_id, settlement_date)")
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_rider_cod_settlement_items_order ON rider_cod_settlement_items(order_id)")


def init_cod_workflow_tables(cursor, conn):
    """Additive schema for payment verification, rider remittances, tips, and deductions."""
    payment_columns = (
        ("online_provider", "VARCHAR(30)" if is_postgres(conn) else "TEXT"),
        ("reference", "VARCHAR(160)" if is_postgres(conn) else "TEXT"),
        ("evidence_url", "TEXT"),
        ("notes", "TEXT"),
        ("tip_amount", "NUMERIC(14, 2) NOT NULL DEFAULT 0" if is_postgres(conn) else "REAL NOT NULL DEFAULT 0"),
        ("tip_status", "VARCHAR(30)" if is_postgres(conn) else "TEXT"),
        ("verified_amount", "NUMERIC(14, 2)" if is_postgres(conn) else "REAL"),
        ("verified_by", "TEXT"),
        ("verified_at", "TIMESTAMP"),
        ("decision_reason", "TEXT"),
    )
    if is_postgres(conn):
        for column, definition in payment_columns:
            cursor.execute(f"ALTER TABLE payments ADD COLUMN IF NOT EXISTS {column} {definition}")
        cursor.execute("""
            UPDATE payments
            SET status = 'reported'
            WHERE idempotency_key LIKE 'proof:%'
              AND status = 'paid'
              AND verified_amount IS NULL
        """)
        cursor.execute("""
            UPDATE payments
            SET verified_amount = amount
            WHERE verified_amount IS NULL
              AND status IN ('paid', 'completed', 'succeeded')
        """)
        for column, definition in (
            ("method", "VARCHAR(30)"),
            ("evidence_url", "TEXT"),
            ("submitted_by", "TEXT"),
            ("idempotency_key", "TEXT"),
            ("submission_source", "VARCHAR(30)"),
        ):
            cursor.execute(f"ALTER TABLE rider_cod_settlements ADD COLUMN IF NOT EXISTS {column} {definition}")
        cursor.execute("CREATE UNIQUE INDEX IF NOT EXISTS idx_rider_cod_settlement_idempotency ON rider_cod_settlements(idempotency_key) WHERE idempotency_key IS NOT NULL")
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS rider_tips (
                id TEXT PRIMARY KEY,
                rider_id TEXT NOT NULL REFERENCES rider_credentials(id),
                order_id TEXT NOT NULL REFERENCES orders(id),
                amount NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
                method VARCHAR(30) NOT NULL,
                reference VARCHAR(160),
                evidence_url TEXT,
                notes TEXT,
                status VARCHAR(30) NOT NULL DEFAULT 'reported',
                idempotency_key TEXT UNIQUE,
                created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
        """)
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS rider_deduction_requests (
                id TEXT PRIMARY KEY,
                rider_id TEXT NOT NULL REFERENCES rider_credentials(id),
                requested_amount NUMERIC(14, 2) NOT NULL CHECK (requested_amount > 0),
                approved_amount NUMERIC(14, 2),
                reason TEXT NOT NULL,
                evidence_url TEXT,
                status VARCHAR(30) NOT NULL DEFAULT 'pending',
                decision_reason TEXT,
                idempotency_key TEXT UNIQUE,
                decided_by TEXT,
                decided_at TIMESTAMP,
                created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
        """)
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS financial_audit_events (
                id TEXT PRIMARY KEY,
                actor_type VARCHAR(30) NOT NULL,
                actor_id TEXT,
                event_type VARCHAR(80) NOT NULL,
                entity_type VARCHAR(80) NOT NULL,
                entity_id TEXT NOT NULL,
                details JSONB NOT NULL DEFAULT '{}'::jsonb,
                created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
        """)
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_rider_tips_rider_created ON rider_tips(rider_id, created_at DESC)")
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_rider_deduction_rider_status ON rider_deduction_requests(rider_id, status)")
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_financial_audit_entity ON financial_audit_events(entity_type, entity_id, created_at DESC)")
        cursor.execute("""
            CREATE OR REPLACE FUNCTION prevent_financial_audit_mutation()
            RETURNS trigger LANGUAGE plpgsql AS $$
            BEGIN
                RAISE EXCEPTION 'financial_audit_events is append-only';
            END;
            $$
        """)
        cursor.execute("DROP TRIGGER IF EXISTS financial_audit_events_append_only ON financial_audit_events")
        cursor.execute("""
            CREATE TRIGGER financial_audit_events_append_only
            BEFORE UPDATE OR DELETE ON financial_audit_events
            FOR EACH ROW EXECUTE FUNCTION prevent_financial_audit_mutation()
        """)
    else:
        cursor.execute("PRAGMA table_info(payments)")
        payment_existing = {row["name"] if isinstance(row, dict) else row[1] for row in cursor.fetchall()}
        for column, definition in payment_columns:
            if column not in payment_existing:
                cursor.execute(f"ALTER TABLE payments ADD COLUMN {column} {definition}")
        cursor.execute("""
            UPDATE payments SET status = 'reported'
            WHERE idempotency_key LIKE 'proof:%'
              AND status = 'paid'
              AND verified_amount IS NULL
        """)
        cursor.execute("""
            UPDATE payments SET verified_amount = amount
            WHERE verified_amount IS NULL AND status IN ('paid', 'completed', 'succeeded')
        """)
        cursor.execute("PRAGMA table_info(rider_cod_settlements)")
        remittance_existing = {row["name"] if isinstance(row, dict) else row[1] for row in cursor.fetchall()}
        for column, definition in (
            ("method", "TEXT"),
            ("evidence_url", "TEXT"),
            ("submitted_by", "TEXT"),
            ("idempotency_key", "TEXT"),
            ("submission_source", "TEXT"),
        ):
            if column not in remittance_existing:
                cursor.execute(f"ALTER TABLE rider_cod_settlements ADD COLUMN {column} {definition}")
        cursor.execute("CREATE UNIQUE INDEX IF NOT EXISTS idx_rider_cod_settlement_idempotency ON rider_cod_settlements(idempotency_key)")
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS rider_tips (
                id TEXT PRIMARY KEY, rider_id TEXT NOT NULL, order_id TEXT NOT NULL,
                amount REAL NOT NULL CHECK (amount > 0), method TEXT NOT NULL,
                reference TEXT, evidence_url TEXT, notes TEXT,
                status TEXT NOT NULL DEFAULT 'reported', idempotency_key TEXT UNIQUE,
                created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
        """)
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS rider_deduction_requests (
                id TEXT PRIMARY KEY, rider_id TEXT NOT NULL,
                requested_amount REAL NOT NULL CHECK (requested_amount > 0),
                approved_amount REAL, reason TEXT NOT NULL, evidence_url TEXT,
                status TEXT NOT NULL DEFAULT 'pending', decision_reason TEXT,
                idempotency_key TEXT UNIQUE, decided_by TEXT, decided_at TIMESTAMP,
                created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
        """)
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS financial_audit_events (
                id TEXT PRIMARY KEY, actor_type TEXT NOT NULL, actor_id TEXT,
                event_type TEXT NOT NULL, entity_type TEXT NOT NULL, entity_id TEXT NOT NULL,
                details TEXT NOT NULL DEFAULT '{}',
                created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
        """)
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_rider_tips_rider_created ON rider_tips(rider_id, created_at)")
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_rider_deduction_rider_status ON rider_deduction_requests(rider_id, status)")
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_financial_audit_entity ON financial_audit_events(entity_type, entity_id, created_at)")
        cursor.execute("""
            CREATE TRIGGER IF NOT EXISTS financial_audit_events_no_update
            BEFORE UPDATE ON financial_audit_events
            BEGIN
                SELECT RAISE(ABORT, 'financial_audit_events is append-only');
            END
        """)
        cursor.execute("""
            CREATE TRIGGER IF NOT EXISTS financial_audit_events_no_delete
            BEFORE DELETE ON financial_audit_events
            BEGIN
                SELECT RAISE(ABORT, 'financial_audit_events is append-only');
            END
        """)


def migrate_products_table(cursor, conn):
    """Ensure products have a numeric stock quantity, independent from availability."""
    try:
        if is_postgres(conn):
            cursor.execute(
                "ALTER TABLE products ADD COLUMN IF NOT EXISTS stockquantity INTEGER"
            )
            cursor.execute("ALTER TABLE products ALTER COLUMN stockquantity DROP NOT NULL")
            cursor.execute("ALTER TABLE products ALTER COLUMN stockquantity DROP DEFAULT")
        else:
            cursor.execute("PRAGMA table_info(products)")
            rows = cursor.fetchall()
            cols = [r[1] if not isinstance(r, dict) else r["name"] for r in rows]
            if "stockQuantity" not in cols:
                cursor.execute(
                    "ALTER TABLE products ADD COLUMN stockQuantity INTEGER DEFAULT NULL"
                )
        conn.commit()
    except Exception as e:
        print(f"Products table migration warning: {e}")


def migrate_customers_table(cursor, conn):
    """Ensure customers table has all required columns (password_hash, address, is_active, updated_at)."""
    try:
        if is_postgres(conn):
            cursor.execute("""
            ALTER TABLE customers ADD COLUMN IF NOT EXISTS password_hash TEXT DEFAULT '';
            ALTER TABLE customers ADD COLUMN IF NOT EXISTS address TEXT;
            ALTER TABLE customers ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT true;
            ALTER TABLE customers ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;
            """)
        else:
            cursor.execute("PRAGMA table_info(customers)")
            rows = cursor.fetchall()
            cols = [r[1] if not isinstance(r, dict) else r['name'] for r in rows]
            if "password_hash" not in cols:
                cursor.execute("ALTER TABLE customers ADD COLUMN password_hash TEXT DEFAULT ''")
            if "address" not in cols:
                cursor.execute("ALTER TABLE customers ADD COLUMN address TEXT")
            if "is_active" not in cols:
                cursor.execute("ALTER TABLE customers ADD COLUMN is_active INTEGER DEFAULT 1")
            if "updated_at" not in cols:
                cursor.execute("ALTER TABLE customers ADD COLUMN updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP")
        conn.commit()
    except Exception as e:
        print(f"Customer table migration warning: {e}")


def migrate_rider_credentials_table(cursor, conn):
    """Ensure rider_credentials table has the vehicle_number column."""
    try:
        if is_postgres(conn):
            cursor.execute("""
            ALTER TABLE rider_credentials ADD COLUMN IF NOT EXISTS vehicle_number VARCHAR(50);
            """)
        else:
            cursor.execute("PRAGMA table_info(rider_credentials)")
            rows = cursor.fetchall()
            cols = [r[1] if not isinstance(r, dict) else r['name'] for r in rows]
            if "vehicle_number" not in cols:
                cursor.execute("ALTER TABLE rider_credentials ADD COLUMN vehicle_number TEXT")
        conn.commit()
    except Exception as e:
        print(f"Rider credentials table migration warning: {e}")

def migrate_orders_table(cursor, conn):
    """Ensure orders table has the current order fields and update existing orders."""
    try:
        if is_postgres(conn):
            cursor.execute("""
            ALTER TABLE orders ADD COLUMN IF NOT EXISTS order_number INTEGER;
            ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivery_location_url TEXT;
            ALTER TABLE orders ADD COLUMN IF NOT EXISTS idempotency_key VARCHAR(120);
            ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivery_fee_payment_method VARCHAR(20);
            ALTER TABLE orders ADD COLUMN IF NOT EXISTS remaining_due DOUBLE PRECISION;
            ALTER TABLE orders ADD COLUMN IF NOT EXISTS customer_name VARCHAR(120);
            ALTER TABLE orders ADD COLUMN IF NOT EXISTS source VARCHAR(24) DEFAULT 'website';
            ALTER TABLE orders ADD COLUMN IF NOT EXISTS alternative_phone VARCHAR(20);
            ALTER TABLE orders ALTER COLUMN payment_status TYPE VARCHAR(50);
            CREATE SEQUENCE IF NOT EXISTS order_number_seq START 1;
            CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_idempotency_key
                ON orders(idempotency_key) WHERE idempotency_key IS NOT NULL;
            """)
        else:
            cursor.execute("PRAGMA table_info(orders)")
            rows = cursor.fetchall()
            cols = [r[1] if not isinstance(r, dict) else r['name'] for r in rows]
            if "order_number" not in cols:
                cursor.execute("ALTER TABLE orders ADD COLUMN order_number INTEGER")
            if "delivery_location_url" not in cols:
                cursor.execute("ALTER TABLE orders ADD COLUMN delivery_location_url TEXT")
            if "idempotency_key" not in cols:
                cursor.execute("ALTER TABLE orders ADD COLUMN idempotency_key TEXT")
            if "delivery_fee_payment_method" not in cols:
                cursor.execute("ALTER TABLE orders ADD COLUMN delivery_fee_payment_method TEXT")
            if "remaining_due" not in cols:
                cursor.execute("ALTER TABLE orders ADD COLUMN remaining_due REAL")
            if "customer_name" not in cols:
                cursor.execute("ALTER TABLE orders ADD COLUMN customer_name TEXT")
            if "source" not in cols:
                cursor.execute("ALTER TABLE orders ADD COLUMN source TEXT DEFAULT 'website'")
            if "alternative_phone" not in cols:
                cursor.execute("ALTER TABLE orders ADD COLUMN alternative_phone TEXT")
            cursor.execute(
                "CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_idempotency_key ON orders(idempotency_key) WHERE idempotency_key IS NOT NULL"
            )
        
        cursor.execute("UPDATE orders SET remaining_due = total WHERE remaining_due IS NULL")
        cursor.execute("UPDATE orders SET source = 'website' WHERE source IS NULL OR source = ''")

        # Update existing orders without order_number
        cursor.execute("SELECT id FROM orders WHERE order_number IS NULL OR order_number = '0'")
        null_orders = cursor.fetchall()
        
        if null_orders:
            # Get current max order number
            cursor.execute("SELECT MAX(order_number) AS max_order_number FROM orders")
            max_row = cursor.fetchone()
            max_num = (
                max_row["max_order_number"] if isinstance(max_row, dict) else max_row[0]
            ) or 0
            
            # Update each order with sequential number
            for row in null_orders:
                order_id = row[0] if not isinstance(row, dict) else row['id']
                max_num += 1
                if is_postgres(conn):
                    cursor.execute("UPDATE orders SET order_number = %s WHERE id = %s", (max_num, order_id))
                else:
                    cursor.execute("UPDATE orders SET order_number = ? WHERE id = ?", (max_num, order_id))
                print(f"Migration: Updated order {order_id} to order_number {max_num}")
        
        conn.commit()
    except Exception as e:
        print(f"Orders table migration warning: {e}")

def normalize_product_dict(p: dict) -> dict:
    """Normalize database column names to match frontend/pydantic camelCase properties."""
    if "instock" in p:
        p["inStock"] = bool(p.pop("instock"))
    elif "inStock" in p:
        p["inStock"] = bool(p["inStock"])
    else:
        p["inStock"] = True

    if "stockquantity" in p:
        quantity = p.pop("stockquantity")
        p["stockQuantity"] = int(quantity) if quantity is not None else None
    elif "stockQuantity" in p:
        quantity = p["stockQuantity"]
        p["stockQuantity"] = int(quantity) if quantity is not None else None
    else:
        p["stockQuantity"] = None
        
    if "originalprice" in p:
        p["originalPrice"] = p.pop("originalprice")
        
    return p

# Database Operations API Helpers
def fetch_all_products(category: Optional[str] = None, query: Optional[str] = None) -> List[Dict[str, Any]]:
    cache_key = f"products:list:{category or 'all'}:{query or 'all'}"
    cached = get_json(cache_key)
    if isinstance(cached, list):
        return cached

    # Try Supabase client first (avoids PostgreSQL timeout issues)
    try:
        from app.db.supabase_client import get_supabase_client
        supabase = get_supabase_client()
        
        supabase_query = supabase.table('products').select('*')

        if category:
            supabase_query = supabase_query.eq('category', category)

        if query:
            supabase_query = supabase_query.or_(f"name.ilike.%{query}%,brand.ilike.%{query}%,description.ilike.%{query}%")

        products = []
        page_size = 500
        offset = 0
        while True:
            result = supabase_query.range(offset, offset + page_size - 1).execute()
            rows = result.data or []
            for r in rows:
                p = normalize_product_dict(r)
                try:
                    p["tags"] = p["tags"] if isinstance(p["tags"], list) else []
                except Exception:
                    p["tags"] = []
                products.append(p)
            if len(rows) < page_size:
                break
            offset += page_size
        print(f"Fetched {len(products)} products from Supabase")
        set_json(cache_key, products)
        return products
    except Exception as e:
        print(f"Supabase fetch failed: {e}, using local database")
    
    # Fallback to local database
    conn = get_connection()
    cursor = get_cursor(conn)
    
    sql = "SELECT * FROM products WHERE 1=1"
    params = []
    
    if category:
        sql += " AND category = ?"
        params.append(category)
    if query:
        sql += " AND (name LIKE ? OR brand LIKE ? OR description LIKE ?)"
        params.extend([f"%{query}%", f"%{query}%", f"%{query}%"])
        
    if is_postgres(conn):
        sql = sql.replace("?", "%s")
        
    try:
        cursor.execute(sql, params)
        rows = cursor.fetchall()
        
        products = []
        for r in rows:
            p = normalize_product_dict(dict(r))
            try:
                p["tags"] = json.loads(p["tags"]) if p["tags"] else []
            except Exception:
                p["tags"] = []
            products.append(p)
            
        set_json(cache_key, products)
        return products
    except Exception as e:
        print(f"Database read error: {e}")
        return []
    finally:
        cursor.close()
        conn.close()
    
    return []

def fetch_product_by_id(product_id: str) -> Optional[Dict[str, Any]]:
    cache_key = f"products:item:{product_id}"
    cached = get_json(cache_key)
    if isinstance(cached, dict):
        return cached

    # Try Supabase client first
    try:
        from app.db.supabase_client import get_supabase_client
        supabase = get_supabase_client()
        
        result = supabase.table('products').select('*').eq('id', product_id).execute()
        if result.data:
            p = normalize_product_dict(result.data[0])
            try:
                p["tags"] = p["tags"] if isinstance(p["tags"], list) else []
            except Exception:
                p["tags"] = []
            print(f"Fetched product {product_id} from Supabase")
            set_json(cache_key, p)
            return p
    except Exception as e:
        print(f"Supabase fetch by ID failed: {e}, using local database")
    
    # Fallback to local database
    conn = get_connection()
    cursor = get_cursor(conn)
    
    sql = "SELECT * FROM products WHERE id = ?"
    if is_postgres(conn):
        sql = sql.replace("?", "%s")
        
    try:
        cursor.execute(sql, (product_id,))
        row = cursor.fetchone()
        
        if not row:
            return None
            
        p = normalize_product_dict(dict(row))
        try:
            p["tags"] = json.loads(p["tags"]) if p["tags"] else []
        except Exception:
            p["tags"] = []
            
        set_json(cache_key, p)
        return p
    except Exception as e:
        print(f"Database get ID error: {e}")
        raise
    finally:
        cursor.close()
        conn.close()

def save_product(p: Dict[str, Any]) -> Dict[str, Any]:
    # Try Supabase client first
    try:
        from app.db.supabase_client import get_supabase_client
        supabase = get_supabase_client()
        
        # Prepare data for Supabase
        mapped = {
            "id": str(p["id"]),
            "name": str(p["name"]),
            "brand": str(p.get("brand", "")),
            "category": str(p.get("category", "")),
            "subcategory": str(p.get("subcategory", "")),
            "price": float(p["price"]),
            "originalPrice": float(p["originalPrice"]) if p.get("originalPrice") is not None else None,
            "volume": str(p.get("volume", "")),
            "abv": str(p.get("abv", "")),
            "image": str(p.get("image", "")),
            "rating": float(p.get("rating", 0)),
            "reviews": int(p.get("reviews", 0)),
            "inStock": 1 if p.get("inStock", True) else 0,
            "stockquantity": int(p["stockQuantity"]) if p.get("stockQuantity") is not None else None,
            "badge": p.get("badge"),
            "description": str(p.get("description", "")),
            "tags": p.get("tags", [])
        }
        
        # Check if product exists
        existing = supabase.table('products').select('id').eq('id', mapped['id']).execute()
        
        if existing.data:
            # Update
            result = supabase.table('products').update(mapped).eq('id', mapped['id']).execute()
            print(f"Updated product {mapped['id']} in Supabase")
        else:
            # Insert
            result = supabase.table('products').insert(mapped).execute()
            print(f"Created product {mapped['id']} in Supabase")
            
        invalidate_product_cache(p["id"])
        return p
    except Exception as e:
        print(f"Supabase save failed: {e}, using local database")
    
    # Fallback to local database
    conn = get_connection()
    cursor = get_cursor(conn)
    
    mapped = {
        "id": str(p["id"]),
        "name": str(p["name"]),
        "brand": str(p.get("brand", "")),
        "category": str(p.get("category", "")),
        "subcategory": str(p.get("subcategory", "")),
        "price": float(p["price"]),
        "originalPrice": float(p["originalPrice"]) if p.get("originalPrice") is not None else None,
        "volume": str(p.get("volume", "")),
        "abv": str(p.get("abv", "")),
        "image": str(p.get("image", "")),
        "rating": float(p.get("rating", 0)),
        "reviews": int(p.get("reviews", 0)),
        "inStock": 1 if p.get("inStock", True) else 0,
        "stockquantity": int(p["stockQuantity"]) if p.get("stockQuantity") is not None else None,
        "badge": p.get("badge"),
        "description": str(p.get("description", "")),
        "tags": json.dumps(p.get("tags", []))
    }
    
    try:
        if is_postgres(conn):
            cursor.execute("""
            INSERT INTO products (
                id, name, brand, category, subcategory, price, originalPrice, 
                volume, abv, image, rating, reviews, inStock, stockquantity, badge, description, tags
            ) VALUES (%(id)s, %(name)s, %(brand)s, %(category)s, %(subcategory)s, %(price)s, %(originalPrice)s, 
                      %(volume)s, %(abv)s, %(image)s, %(rating)s, %(reviews)s, %(inStock)s, %(stockquantity)s, %(badge)s, %(description)s, %(tags)s)
            ON CONFLICT (id) DO UPDATE SET
                name = EXCLUDED.name,
                brand = EXCLUDED.brand,
                category = EXCLUDED.category,
                subcategory = EXCLUDED.subcategory,
                price = EXCLUDED.price,
                originalPrice = EXCLUDED.originalPrice,
                volume = EXCLUDED.volume,
                abv = EXCLUDED.abv,
                image = EXCLUDED.image,
                rating = EXCLUDED.rating,
                reviews = EXCLUDED.reviews,
                inStock = EXCLUDED.inStock,
                stockquantity = EXCLUDED.stockquantity,
                badge = EXCLUDED.badge,
                description = EXCLUDED.description,
                tags = EXCLUDED.tags
            """, mapped)
        else:
            cursor.execute("""
            INSERT OR REPLACE INTO products (
                id, name, brand, category, subcategory, price, originalPrice, 
                volume, abv, image, rating, reviews, inStock, stockquantity, badge, description, tags
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                mapped["id"], mapped["name"], mapped["brand"], mapped["category"], mapped["subcategory"],
                mapped["price"], mapped["originalPrice"], mapped["volume"], mapped["abv"], 
                mapped["image"], mapped["rating"], mapped["reviews"], mapped["inStock"], mapped["stockquantity"], mapped["badge"],
                mapped["description"], mapped["tags"]
            ))
        conn.commit()
        invalidate_product_cache(p["id"])
        return p
    except Exception as e:
        print(f"Database save product error: {e}")
        conn.rollback()
        return p
    finally:
        cursor.close()
        conn.close()

def remove_product(product_id: str) -> bool:
    conn = get_connection()
    cursor = get_cursor(conn)
    
    sql = "DELETE FROM products WHERE id = ?"
    if is_postgres(conn):
        sql = sql.replace("?", "%s")
        
    try:
        cursor.execute(sql, (product_id,))
        affected = cursor.rowcount
        conn.commit()
        if affected > 0:
            invalidate_product_cache(product_id)
        return affected > 0
    except Exception as e:
        print(f"Database remove product error: {e}")
        conn.rollback()
        return False
    finally:
        cursor.close()
        conn.close()


def invalidate_product_cache(product_id: str) -> None:
    delete(f"products:item:{product_id}")
    delete_pattern("products:list:*")

# Rider Credentials Operations
def fetch_rider_by_phone(phone_number: str) -> Optional[Dict[str, Any]]:
    """Fetch rider credentials by phone number (for authentication)."""
    conn = get_connection()
    cursor = get_cursor(conn)
    
    sql = "SELECT * FROM rider_credentials WHERE phone_number = ?"
    if is_postgres(conn):
        sql = sql.replace("?", "%s")
        
    try:
        cursor.execute(sql, (phone_number,))
        row = cursor.fetchone()
        
        if not row:
            return None
            
        return dict(row)
    except Exception as e:
        print(f"Database fetch rider by phone error: {e}")
        raise RuntimeError("Could not look up rider credentials.") from e
    finally:
        cursor.close()
        conn.close()

def fetch_rider_by_id(rider_id: str) -> Optional[Dict[str, Any]]:
    """Fetch rider credentials by ID."""
    conn = get_connection()
    cursor = get_cursor(conn)
    
    sql = "SELECT * FROM rider_credentials WHERE id = ?"
    if is_postgres(conn):
        sql = sql.replace("?", "%s")
        
    try:
        cursor.execute(sql, (rider_id,))
        row = cursor.fetchone()
        
        if not row:
            return None
            
        return dict(row)
    except Exception as e:
        print(f"Database fetch rider by ID error: {e}")
        return None
    finally:
        cursor.close()
        conn.close()

def fetch_all_riders(status: Optional[str] = None) -> List[Dict[str, Any]]:
    """Fetch all riders, optionally filtered by status."""
    conn = get_connection()
    cursor = get_cursor(conn)
    
    sql = "SELECT * FROM rider_credentials WHERE 1=1"
    params = []
    
    if status:
        sql += " AND status = ?"
        params.append(status)
        
    if is_postgres(conn):
        sql = sql.replace("?", "%s")
        
    try:
        cursor.execute(sql, params)
        rows = cursor.fetchall()
        return [dict(row) for row in rows]
    except Exception as e:
        print(f"Database fetch all riders error: {e}")
        return []
    finally:
        cursor.close()
        conn.close()

def fetch_available_riders() -> List[Dict[str, Any]]:
    """Fetch riders who are available for new deliveries (active and not currently delivering)."""
    conn = get_connection()
    cursor = get_cursor(conn)
    
    sql = """
        SELECT * FROM rider_credentials 
        WHERE status = 'active' 
        AND id NOT IN (
            SELECT DISTINCT rider_id FROM orders 
            WHERE status IN ('out_for_delivery', 'picked_up') 
            AND rider_id IS NOT NULL
        )
        ORDER BY created_at ASC
    """
    
    if is_postgres(conn):
        sql = sql.replace("?", "%s")
        
    try:
        cursor.execute(sql)
        rows = cursor.fetchall()
        return [dict(row) for row in rows]
    except Exception as e:
        print(f"Database fetch available riders error: {e}")
        return []
    finally:
        cursor.close()
        conn.close()

def save_rider(rider: Dict[str, Any]) -> Dict[str, Any]:
    """Create or update rider credentials."""
    conn = get_connection()
    cursor = get_cursor(conn)
    
    try:
        if is_postgres(conn):
            cursor.execute("""
            UPDATE rider_credentials SET
                phone_number = %(phone_number)s,
                password_hash = %(password_hash)s,
                name = %(name)s,
                vehicle_type = %(vehicle_type)s,
                vehicle_number = %(vehicle_number)s,
                status = %(status)s,
                is_admin = %(is_admin)s,
                is_available = %(is_available)s,
                total_earnings = %(total_earnings)s,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = %(id)s
            """, {**rider, "is_available": rider.get("is_available", True)})
            if cursor.rowcount:
                conn.commit()
                return rider

            cursor.execute("""
            INSERT INTO rider_credentials (
                id, phone_number, password_hash, name, vehicle_type, vehicle_number, status, is_admin, is_available, total_earnings
            ) VALUES (%(id)s, %(phone_number)s, %(password_hash)s, %(name)s, %(vehicle_type)s, %(vehicle_number)s, %(status)s, %(is_admin)s, %(is_available)s, %(total_earnings)s)
            ON CONFLICT (phone_number) DO UPDATE SET
                password_hash = EXCLUDED.password_hash,
                name = EXCLUDED.name,
                vehicle_type = EXCLUDED.vehicle_type,
                vehicle_number = EXCLUDED.vehicle_number,
                status = EXCLUDED.status,
                is_admin = EXCLUDED.is_admin,
                is_available = EXCLUDED.is_available,
                total_earnings = EXCLUDED.total_earnings,
                updated_at = CURRENT_TIMESTAMP
            """, {**rider, "is_available": rider.get("is_available", True)})
        else:
            values = (
                rider["id"], rider["phone_number"], rider["password_hash"],
                rider["name"], rider["vehicle_type"], rider.get("vehicle_number"), rider["status"],
                rider.get("is_admin", False), rider.get("is_available", True), rider["total_earnings"]
            )
            cursor.execute("""
            UPDATE rider_credentials SET
                phone_number = ?, password_hash = ?, name = ?, vehicle_type = ?,
                vehicle_number = ?, status = ?, is_admin = ?, is_available = ?,
                total_earnings = ?, updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
            """, (*values[1:], values[0]))
            if not cursor.rowcount:
                cursor.execute("""
                INSERT OR REPLACE INTO rider_credentials (
                    id, phone_number, password_hash, name, vehicle_type, vehicle_number, status, is_admin, is_available, total_earnings
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """, values)
        conn.commit()
        return rider
    except Exception as e:
        print(f"Database save rider error: {e}")
        conn.rollback()
        raise RuntimeError("Could not save rider credentials.") from e
    finally:
        cursor.close()
        conn.close()

class RiderHasHistoryError(RuntimeError):
    """Raised when rider history prevents permanent credential deletion."""


def delete_rider(rider_id: str) -> bool:
    """Delete rider credentials by ID."""
    conn = get_connection()
    cursor = get_cursor(conn)
    
    sql = "DELETE FROM rider_credentials WHERE id = ?"
    if is_postgres(conn):
        sql = sql.replace("?", "%s")
        
    try:
        cursor.execute(sql, (rider_id,))
        affected = cursor.rowcount
        conn.commit()
        return affected > 0
    except psycopg2.IntegrityError as e:
        conn.rollback()
        raise RiderHasHistoryError(
            "Rider has linked orders or financial records."
        ) from e
    except Exception as e:
        print(f"Database delete rider error: {e}")
        conn.rollback()
        raise RuntimeError("Could not delete rider credentials.") from e
    finally:
        cursor.close()
        conn.close()

# Orders Operations
def fetch_orders_by_rider(rider_id: str, status: Optional[str] = None) -> List[Dict[str, Any]]:
    """Fetch orders for a specific rider, optionally filtered by status."""
    conn = get_connection()
    cursor = get_cursor(conn)
    
    sql = """
        SELECT o.*, COALESCE(c.name, o.customer_name) AS customer_name,
               COALESCE(o.customer_phone, c.phone_number) AS customer_phone
        FROM orders o
        LEFT JOIN customers c ON c.id = o.customer_id
        WHERE o.rider_id = ?
    """
    params = [rider_id]
    
    if status:
        # Handle comma-separated status values
        status_list = [s.strip() for s in status.split(',')]
        placeholders = ','.join(['?' for _ in status_list])
        sql += f" AND o.status IN ({placeholders})"
        params.extend(status_list)
        
    sql += " ORDER BY created_at DESC"
    
    if is_postgres(conn):
        sql = sql.replace("?", "%s")
        
    try:
        cursor.execute(sql, params)
        rows = cursor.fetchall()
        orders = []
        for row in rows:
            order = dict(row)
            order["items"] = _deserialize_order_items(order.get("items"))
            orders.append(order)
        return orders
    except Exception as e:
        print(f"Database fetch orders by rider error: {e}")
        raise RuntimeError("Could not fetch rider orders.") from e
    finally:
        cursor.close()
        conn.close()

def fetch_all_orders(status: Optional[str] = None) -> List[Dict[str, Any]]:
    """Fetch all orders for the admin dashboard with customer details."""
    conn = get_connection()
    cursor = get_cursor(conn)
    try:
        sql = """
            SELECT o.*, COALESCE(c.name, o.customer_name) as customer_name,
                   COALESCE(o.customer_phone, c.phone_number) as customer_phone
            FROM orders o
            LEFT JOIN customers c ON o.customer_id = c.id
        """
        params = []
        if status:
            sql += " WHERE o.status = ?"
            params.append(status)
        sql += " ORDER BY o.created_at DESC"
        if is_postgres(conn):
            sql = sql.replace("?", "%s")
        cursor.execute(sql, tuple(params))
        rows = cursor.fetchall()
        orders = []
        for row in rows:
            order = dict(row)
            order["items"] = _deserialize_order_items(order.get("items"))
            # Fallback for customer name if not found in join
            if not order.get("customer_name") or order.get("customer_name") == "Customer":
                order["customer_name"] = "Unknown Customer"
            orders.append(order)
        return orders
    finally:
        cursor.close()
        conn.close()


def delete_order(order_id: str) -> bool:
    """Delete an order and all database records that directly reference it."""
    conn = get_connection()
    cursor = get_cursor(conn)
    placeholder = "%s" if is_postgres(conn) else "?"
    try:
        cursor.execute(
            f"SELECT id FROM orders WHERE id = {placeholder}",
            (order_id,),
        )
        if not cursor.fetchone():
            return False

        related_tables = [
            ("order_status_history", "order_id"),
            ("delivery_ratings", "order_id"),
            ("rider_earnings", "order_id"),
            ("customer_loyalty_transactions", "order_id"),
            ("notifications", "order_id"),
            ("payments", "order_id"),
            ("rider_cod_settlement_items", "order_id"),
            ("rider_tips", "order_id"),
        ]
        for table, column in related_tables:
            if is_postgres(conn):
                cursor.execute(
                    "SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = %s)",
                    (table,),
                )
                row = cursor.fetchone()
                exists = bool(row.get("exists")) if isinstance(row, dict) else bool(row and row[0])
            else:
                cursor.execute(
                    "SELECT EXISTS (SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?)",
                    (table,),
                )
                exists = bool(cursor.fetchone()[0])
            if exists:
                cursor.execute(
                    f"DELETE FROM {table} WHERE {column} = {placeholder}",
                    (order_id,),
                )

        cursor.execute(
            f"DELETE FROM orders WHERE id = {placeholder}",
            (order_id,),
        )
        conn.commit()
        return cursor.rowcount > 0
    except Exception:
        conn.rollback()
        raise
    finally:
        cursor.close()
        conn.close()
def fetch_customer_by_id(customer_id: str) -> Optional[Dict[str, Any]]:
    """Fetch customer by ID."""
    conn = get_connection()
    cursor = get_cursor(conn)
    
    sql = "SELECT * FROM customers WHERE id = ?"
    if is_postgres(conn):
        sql = sql.replace("?", "%s")
        
    try:
        cursor.execute(sql, (customer_id,))
        row = cursor.fetchone()
        
        if not row:
            return None
            
        return dict(row)
    except Exception as e:
        print(f"Database fetch customer by id error: {e}")
        return None
    finally:
        cursor.close()
        conn.close()

def fetch_order_by_id(order_id: str) -> Optional[Dict[str, Any]]:
    """Fetch order by ID."""
    conn = get_connection()
    cursor = get_cursor(conn)
    
    sql = "SELECT * FROM orders WHERE id = ?"
    if is_postgres(conn):
        sql = sql.replace("?", "%s")
        
    try:
        cursor.execute(sql, (order_id,))
        row = cursor.fetchone()
        
        if not row:
            return None
            
        order = dict(row)
        order["items"] = _deserialize_order_items(order.get("items"))
        return order
    except Exception as e:
        print(f"Database fetch order by ID error: {e}")
        raise
    finally:
        cursor.close()
        conn.close()


def fetch_order_by_number(order_number: int) -> Optional[Dict[str, Any]]:
    """Fetch an order by its customer-facing order number."""
    conn = get_connection()
    cursor = get_cursor(conn)
    placeholder = "%s" if is_postgres(conn) else "?"
    try:
        cursor.execute(
            f"SELECT * FROM orders WHERE CAST(order_number AS TEXT) = {placeholder}",
            (str(order_number),),
        )
        row = cursor.fetchone()
        if not row:
            return None
        order = dict(row)
        order["items"] = _deserialize_order_items(order.get("items"))
        return order
    except Exception as error:
        print(f"Database fetch order by number error: {error}")
        raise
    finally:
        cursor.close()
        conn.close()


def fetch_order_by_idempotency_key(idempotency_key: str, customer_id: str) -> Optional[Dict[str, Any]]:
    conn = get_connection()
    cursor = get_cursor(conn)
    placeholder = "%s" if is_postgres(conn) else "?"
    try:
        cursor.execute(
            f"SELECT * FROM orders WHERE idempotency_key = {placeholder} AND customer_id = {placeholder}",
            (idempotency_key, customer_id),
        )
        row = cursor.fetchone()
        if not row:
            return None
        order = dict(row)
        order["items"] = _deserialize_order_items(order.get("items"))
        return order
    finally:
        cursor.close()
        conn.close()

def save_order(order: Dict[str, Any], payment_record: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    """Create or update an order."""
    conn = get_connection()
    cursor = get_cursor(conn)
    order.setdefault("customer_name", None)
    order.setdefault("source", "website")
    order.setdefault("idempotency_key", None)
    order.setdefault("rider_id", None)
    order.setdefault("payment_method", "cod")
    order.setdefault("payment_status", "pending")
    order.setdefault("delivery_fee_payment_method", None)
    order.setdefault("coupon_code", None)
    order.setdefault("discount_amount", 0)
    order.setdefault("payment_screenshot", None)
    order.setdefault("customer_phone", None)
    order.setdefault("alternative_phone", None)
    order.setdefault("delivery_location_url", None)
    order.setdefault("created_by", "system")

    # Serialize items to JSON
    items_json = json.dumps(order["items"]) if isinstance(order["items"], list) else order["items"]

    try:
        if is_postgres(conn):
            placeholder = "%s"
            cursor.execute("SELECT id, status FROM orders WHERE id = %s", (order["id"],))
            existing_order = cursor.fetchone()
            is_new_order = existing_order is None
            if is_new_order:
                coupon_code = str(order.get("coupon_code") or "").strip().upper()
                if coupon_code:
                    cursor.execute("SELECT * FROM coupons WHERE code = %s FOR UPDATE", (coupon_code,))
                    coupon_row = cursor.fetchone()
                    if not coupon_row:
                        raise ValueError("Coupon is no longer available.")
                    coupon = dict(coupon_row) if isinstance(coupon_row, dict) else dict(zip([column[0] for column in cursor.description], coupon_row))

                    def as_utc(value):
                        parsed = value if isinstance(value, datetime) else datetime.fromisoformat(str(value).replace("Z", "+00:00"))
                        return parsed.replace(tzinfo=timezone.utc) if parsed.tzinfo is None else parsed

                    now = datetime.now(timezone.utc)
                    if not coupon.get("is_active") or now < as_utc(coupon["valid_from"]) or now > as_utc(coupon["valid_until"]):
                        raise ValueError("Coupon is expired or no longer active.")
                    if coupon.get("usage_limit") is not None and int(coupon.get("usage_count") or 0) >= int(coupon["usage_limit"]):
                        raise ValueError("Coupon usage limit reached.")
                    if float(order.get("subtotal") or 0) < float(coupon.get("minimum_order_amount") or 0):
                        raise ValueError("Minimum order amount for this coupon has not been met.")
                    cursor.execute(
                        "UPDATE coupons SET usage_count = usage_count + 1, updated_at = CURRENT_TIMESTAMP WHERE code = %s",
                        (coupon_code,),
                    )
                    order["coupon_code"] = coupon_code
                points_redeemed = int(order.get("points_redeemed") or 0)
                if points_redeemed:
                    cursor.execute(
                        "INSERT INTO customer_loyalty_accounts (customer_id, points) VALUES (%s, 0) ON CONFLICT (customer_id) DO NOTHING",
                        (order["customer_id"],),
                    )
                    cursor.execute("SELECT points FROM customer_loyalty_accounts WHERE customer_id = %s FOR UPDATE", (order["customer_id"],))
                    balance = int(cursor.fetchone()["points"])
                    if points_redeemed < 100 or points_redeemed > balance:
                        raise ValueError("Loyalty balance is insufficient for this redemption.")
                    cursor.execute(
                        "UPDATE customer_loyalty_accounts SET points = points - %s, updated_at = CURRENT_TIMESTAMP WHERE customer_id = %s",
                        (points_redeemed, order["customer_id"]),
                    )
                    cursor.execute(
                        "INSERT INTO customer_loyalty_transactions (id, customer_id, order_id, transaction_type, points) VALUES (%s, %s, %s, 'redeem', %s)",
                        (str(uuid.uuid4()), order["customer_id"], order["id"], points_redeemed),
                    )
                for item in order.get("items", []):
                    product_id = item.get("product_id")
                    quantity = int(item.get("quantity", 0))
                    if not product_id or quantity <= 0:
                        raise ValueError("Order items must include a product and positive quantity.")
                    cursor.execute(
                        "SELECT name, price, stockquantity, instock FROM products WHERE id = %s FOR UPDATE",
                        (product_id,),
                    )
                    product_row = cursor.fetchone()
                    if not product_row:
                        raise ValueError(f"Product {product_id} no longer exists.")
                    product = dict(product_row) if isinstance(product_row, dict) else dict(zip([column[0] for column in cursor.description], product_row))
                    if not product.get("instock"):
                        raise ValueError(f"Product {product_id} is unavailable.")
                    if abs(float(item.get("price", 0)) - float(product["price"])) > 0.01:
                        raise ValueError(f"Price changed for product {product_id}; refresh the cart.")
                    quantity_in_stock = product.get("stockquantity")
                    if quantity_in_stock is None:
                        raise ValueError(f"Stock count is not initialized for {product['name']}. Add stock in Inventory before accepting orders.")
                    if quantity > int(quantity_in_stock):
                        raise ValueError(f"Insufficient stock for {product_id}.")
                    previous_quantity = int(quantity_in_stock)
                    new_quantity = previous_quantity - quantity
                    cursor.execute(
                        "UPDATE products SET stockquantity = stockquantity - %s WHERE id = %s",
                        (quantity, product_id),
                    )
                    cursor.execute(
                        """
                        INSERT INTO inventory_movements
                            (id, product_id, product_name, movement_type, quantity, previous_quantity, new_quantity, reason, reference_id, created_by)
                        VALUES (%s, %s, %s, 'sale', %s, %s, %s, %s, %s, %s)
                        """,
                        (str(uuid.uuid4()), product_id, product["name"], quantity, previous_quantity, new_quantity, "Customer order", order["id"], order["created_by"]),
                    )
            # Auto-assign order_number if not provided
            if "order_number" not in order or order["order_number"] is None:
                cursor.execute("SELECT nextval('order_number_seq') AS order_number")
                sequence_row = cursor.fetchone()
                order_number = (
                    sequence_row["order_number"]
                    if isinstance(sequence_row, dict)
                    else sequence_row[0]
                )
                order["order_number"] = order_number

            cursor.execute("""
            INSERT INTO orders (
                id, idempotency_key, order_number, customer_id, rider_id, status, items, subtotal, delivery_fee,
                tax, total, delivery_address, delivery_notes, payment_method, payment_status,
                delivery_fee_payment_method, remaining_due, coupon_code, discount_amount, payment_screenshot, customer_phone, alternative_phone, delivery_location_url,
                customer_name, source
                ) VALUES (%(id)s, %(idempotency_key)s, %(order_number)s, %(customer_id)s, %(rider_id)s, %(status)s, %(items)s,
                          %(subtotal)s, %(delivery_fee)s, %(tax)s, %(total)s, %(delivery_address)s, %(delivery_notes)s,
                          %(payment_method)s, %(payment_status)s, %(delivery_fee_payment_method)s, %(remaining_due)s, %(coupon_code)s, %(discount_amount)s, %(payment_screenshot)s, %(customer_phone)s, %(alternative_phone)s, %(delivery_location_url)s,
                          %(customer_name)s, %(source)s)
            ON CONFLICT (id) DO UPDATE SET
                status = EXCLUDED.status,
                rider_id = EXCLUDED.rider_id,
                payment_status = EXCLUDED.payment_status,
                remaining_due = EXCLUDED.remaining_due,
                payment_method = EXCLUDED.payment_method,
                delivery_fee_payment_method = EXCLUDED.delivery_fee_payment_method,
                delivery_notes = EXCLUDED.delivery_notes,
                customer_name = EXCLUDED.customer_name,
                source = EXCLUDED.source,
                updated_at = CURRENT_TIMESTAMP
            """, {
                **order,
                "items": items_json,
                "idempotency_key": order.get("idempotency_key"),
                "remaining_due": order.get("remaining_due", order.get("total", 0)),
            })
            if is_new_order:
                cursor.execute(
                    "INSERT INTO order_status_history (id, order_id, status, changed_at) VALUES (%s, %s, %s, CURRENT_TIMESTAMP)",
                    (str(uuid.uuid4()), order["id"], order.get("status", "pending")),
                )
            else:
                previous_status = existing_order["status"] if isinstance(existing_order, dict) else existing_order[1]
                if previous_status != order.get("status"):
                    cursor.execute(
                        "INSERT INTO order_status_history (id, order_id, status, changed_at) VALUES (%s, %s, %s, CURRENT_TIMESTAMP)",
                        (str(uuid.uuid4()), order["id"], order.get("status", "pending")),
                    )
                    if order.get("status") == "delivered":
                        earned_points = max(0, int(float(order.get("total") or 0) // 100))
                        if earned_points:
                            cursor.execute(
                                "INSERT INTO customer_loyalty_accounts (customer_id, points) VALUES (%s, 0) ON CONFLICT (customer_id) DO NOTHING",
                                (order["customer_id"],),
                            )
                            cursor.execute(
                                """INSERT INTO customer_loyalty_transactions (id, customer_id, order_id, transaction_type, points)
                                   VALUES (%s, %s, %s, 'earn', %s)
                                   ON CONFLICT (customer_id, order_id, transaction_type) DO NOTHING
                                   RETURNING id""",
                                (str(uuid.uuid4()), order["customer_id"], order["id"], earned_points),
                            )
                            if cursor.fetchone() is not None:
                                cursor.execute(
                                    "UPDATE customer_loyalty_accounts SET points = points + %s, updated_at = CURRENT_TIMESTAMP WHERE customer_id = %s",
                                    (earned_points, order["customer_id"]),
                                )
            if payment_record:
                cursor.execute(
                    """INSERT INTO payments
                       (id, idempotency_key, order_id, customer_id, amount, method, status, paid_at,
                        cash_amount, online_amount, online_provider, rider_id, reference, evidence_url, notes, tip_amount,
                        created_at, updated_at)
                       VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s,
                               CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
                       ON CONFLICT (idempotency_key) DO NOTHING""",
                    (
                        payment_record["id"],
                        payment_record["idempotency_key"],
                        payment_record["order_id"],
                        payment_record.get("customer_id"),
                        payment_record["amount"],
                        payment_record["method"],
                        payment_record["status"],
                        payment_record.get("paid_at"),
                        payment_record.get("cash_amount", 0),
                        payment_record.get("online_amount", 0),
                        payment_record.get("online_provider"),
                        payment_record.get("rider_id"),
                        payment_record.get("reference"),
                        payment_record.get("evidence_url"),
                        payment_record.get("notes"),
                        payment_record.get("tip_amount", 0),
                    ),
                )
                if cursor.rowcount:
                    cursor.execute(
                        """INSERT INTO financial_audit_events
                           (id, actor_type, actor_id, event_type, entity_type, entity_id, details)
                           VALUES (%s, %s, %s, %s, 'payment', %s, %s::jsonb)""",
                        (
                            str(uuid.uuid4()),
                            "rider" if payment_record.get("rider_id") else "system",
                            payment_record.get("rider_id"),
                            "payment_reported",
                            payment_record["id"],
                            json.dumps({
                                "order_id": payment_record["order_id"],
                                "amount": payment_record["amount"],
                                "method": payment_record["method"],
                                "online_provider": payment_record.get("online_provider"),
                                "rider_id": payment_record.get("rider_id"),
                                "tip_amount": payment_record.get("tip_amount", 0),
                            }),
                        ),
                    )
        else:
            cursor.execute("SELECT id, status FROM orders WHERE id = ?", (order["id"],))
            existing_order = cursor.fetchone()
            is_new_order = existing_order is None
            if is_new_order:
                coupon_code = str(order.get("coupon_code") or "").strip().upper()
                if coupon_code:
                    cursor.execute("SELECT * FROM coupons WHERE code = ?", (coupon_code,))
                    coupon_row = cursor.fetchone()
                    if not coupon_row:
                        raise ValueError("Coupon is no longer available.")
                    coupon = dict(coupon_row) if isinstance(coupon_row, dict) else dict(zip([column[0] for column in cursor.description], coupon_row))

                    def as_utc(value):
                        parsed = value if isinstance(value, datetime) else datetime.fromisoformat(str(value).replace("Z", "+00:00"))
                        return parsed.replace(tzinfo=timezone.utc) if parsed.tzinfo is None else parsed

                    now = datetime.now(timezone.utc)
                    if not coupon.get("is_active") or now < as_utc(coupon["valid_from"]) or now > as_utc(coupon["valid_until"]):
                        raise ValueError("Coupon is expired or no longer active.")
                    if coupon.get("usage_limit") is not None and int(coupon.get("usage_count") or 0) >= int(coupon["usage_limit"]):
                        raise ValueError("Coupon usage limit reached.")
                    if float(order.get("subtotal") or 0) < float(coupon.get("minimum_order_amount") or 0):
                        raise ValueError("Minimum order amount for this coupon has not been met.")
                    cursor.execute("UPDATE coupons SET usage_count = usage_count + 1, updated_at = CURRENT_TIMESTAMP WHERE code = ?", (coupon_code,))
                    order["coupon_code"] = coupon_code
                points_redeemed = int(order.get("points_redeemed") or 0)
                if points_redeemed:
                    cursor.execute("INSERT OR IGNORE INTO customer_loyalty_accounts (customer_id, points) VALUES (?, 0)", (order["customer_id"],))
                    cursor.execute("SELECT points FROM customer_loyalty_accounts WHERE customer_id = ?", (order["customer_id"],))
                    balance = int(cursor.fetchone()[0])
                    if points_redeemed < 100 or points_redeemed > balance:
                        raise ValueError("Loyalty balance is insufficient for this redemption.")
                    cursor.execute(
                        "UPDATE customer_loyalty_accounts SET points = points - ?, updated_at = CURRENT_TIMESTAMP WHERE customer_id = ?",
                        (points_redeemed, order["customer_id"]),
                    )
                    cursor.execute(
                        "INSERT INTO customer_loyalty_transactions (id, customer_id, order_id, transaction_type, points) VALUES (?, ?, ?, 'redeem', ?)",
                        (str(uuid.uuid4()), order["customer_id"], order["id"], points_redeemed),
                    )
                for item in order.get("items", []):
                    product_id = item.get("product_id")
                    quantity = int(item.get("quantity", 0))
                    if not product_id or quantity <= 0:
                        raise ValueError("Order items must include a product and positive quantity.")
                    cursor.execute("SELECT name, price, stockQuantity, inStock FROM products WHERE id = ?", (product_id,))
                    product_row = cursor.fetchone()
                    if not product_row:
                        raise ValueError(f"Product {product_id} no longer exists.")
                    product = dict(product_row) if isinstance(product_row, dict) else dict(zip([column[0] for column in cursor.description], product_row))
                    if not product.get("inStock"):
                        raise ValueError(f"Product {product_id} is unavailable.")
                    if abs(float(item.get("price", 0)) - float(product["price"])) > 0.01:
                        raise ValueError(f"Price changed for product {product_id}; refresh the cart.")
                    quantity_in_stock = product.get("stockQuantity")
                    if quantity_in_stock is None:
                        raise ValueError(f"Stock count is not initialized for {product['name']}. Add stock in Inventory before accepting orders.")
                    if quantity > int(quantity_in_stock):
                        raise ValueError(f"Insufficient stock for product {product_id}.")
                    previous_quantity = int(quantity_in_stock)
                    new_quantity = previous_quantity - quantity
                    cursor.execute("UPDATE products SET stockQuantity = stockQuantity - ? WHERE id = ?", (quantity, product_id))
                    cursor.execute(
                        """
                        INSERT INTO inventory_movements
                            (id, product_id, product_name, movement_type, quantity, previous_quantity, new_quantity, reason, reference_id, created_by)
                        VALUES (?, ?, ?, 'sale', ?, ?, ?, ?, ?, ?)
                        """,
                        (str(uuid.uuid4()), product_id, product["name"], quantity, previous_quantity, new_quantity, "Customer order", order["id"], order["created_by"]),
                    )
            # Auto-assign order_number if not provided
            if "order_number" not in order or order["order_number"] is None:
                cursor.execute("SELECT MAX(order_number) FROM orders")
                max_num = cursor.fetchone()[0] or 0
                order["order_number"] = max_num + 1

            cursor.execute("""
            INSERT OR REPLACE INTO orders (
                id, idempotency_key, order_number, customer_id, rider_id, status, items, subtotal, delivery_fee,
                tax, total, delivery_address, delivery_notes, payment_method, payment_status, delivery_fee_payment_method,
                remaining_due, coupon_code, discount_amount, payment_screenshot, customer_phone, alternative_phone, delivery_location_url,
                customer_name, source
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                order["id"], order.get("idempotency_key"), order["order_number"], order["customer_id"], order["rider_id"], order["status"],
                items_json, order["subtotal"], order["delivery_fee"], order["tax"],
                order["total"], order["delivery_address"], order["delivery_notes"],
                order.get("payment_method", "cod"), order.get("payment_status", "pending"), order.get("delivery_fee_payment_method"), order.get("remaining_due", order.get("total", 0)),
                order.get("coupon_code"), order.get("discount_amount", 0), order.get("payment_screenshot"), order.get("customer_phone"), order.get("alternative_phone"), order.get("delivery_location_url"),
                order.get("customer_name"), order.get("source", "website")
            ))
            if is_new_order:
                cursor.execute(
                    "INSERT INTO order_status_history (id, order_id, status, changed_at) VALUES (?, ?, ?, CURRENT_TIMESTAMP)",
                    (str(uuid.uuid4()), order["id"], order.get("status", "pending")),
                )
            else:
                previous_status = existing_order["status"] if isinstance(existing_order, dict) else existing_order[1]
                if previous_status != order.get("status"):
                    cursor.execute(
                        "INSERT INTO order_status_history (id, order_id, status, changed_at) VALUES (?, ?, ?, CURRENT_TIMESTAMP)",
                        (str(uuid.uuid4()), order["id"], order.get("status", "pending")),
                    )
                    if order.get("status") == "delivered":
                        earned_points = max(0, int(float(order.get("total") or 0) // 100))
                        if earned_points:
                            cursor.execute("INSERT OR IGNORE INTO customer_loyalty_accounts (customer_id, points) VALUES (?, 0)", (order["customer_id"],))
                            cursor.execute(
                                "INSERT OR IGNORE INTO customer_loyalty_transactions (id, customer_id, order_id, transaction_type, points) VALUES (?, ?, ?, 'earn', ?)",
                                (str(uuid.uuid4()), order["customer_id"], order["id"], earned_points),
                            )
                            if cursor.rowcount:
                                cursor.execute(
                                    "UPDATE customer_loyalty_accounts SET points = points + ?, updated_at = CURRENT_TIMESTAMP WHERE customer_id = ?",
                                    (earned_points, order["customer_id"]),
                                )
            if payment_record:
                cursor.execute(
                    """INSERT OR IGNORE INTO payments
                       (id, idempotency_key, order_id, customer_id, amount, method, status, paid_at,
                        cash_amount, online_amount, online_provider, rider_id, reference, evidence_url, notes, tip_amount,
                        created_at, updated_at)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)""",
                    (
                        payment_record["id"],
                        payment_record["idempotency_key"],
                        payment_record["order_id"],
                        payment_record.get("customer_id"),
                        payment_record["amount"],
                        payment_record["method"],
                        payment_record["status"],
                        payment_record.get("paid_at"),
                        payment_record.get("cash_amount", 0),
                        payment_record.get("online_amount", 0),
                        payment_record.get("online_provider"),
                        payment_record.get("rider_id"),
                        payment_record.get("reference"),
                        payment_record.get("evidence_url"),
                        payment_record.get("notes"),
                        payment_record.get("tip_amount", 0),
                    ),
                )
                if cursor.rowcount:
                    cursor.execute(
                        """INSERT INTO financial_audit_events
                           (id, actor_type, actor_id, event_type, entity_type, entity_id, details)
                           VALUES (?, ?, ?, ?, 'payment', ?, ?)""",
                        (
                            str(uuid.uuid4()),
                            "rider" if payment_record.get("rider_id") else "system",
                            payment_record.get("rider_id"),
                            "payment_reported",
                            payment_record["id"],
                            json.dumps({
                                "order_id": payment_record["order_id"],
                                "amount": payment_record["amount"],
                                "method": payment_record["method"],
                                "online_provider": payment_record.get("online_provider"),
                                "rider_id": payment_record.get("rider_id"),
                                "tip_amount": payment_record.get("tip_amount", 0),
                            }),
                        ),
                    )
        conn.commit()
        return order
    except Exception as e:
        print(f"Database save order error: {e}")
        conn.rollback()
        raise
    finally:
        cursor.close()
        conn.close()

def update_order_status(order_id: str, status: str) -> bool:
    """Update order status."""
    conn = get_connection()
    cursor = get_cursor(conn)
    
    try:
        placeholder = "%s" if is_postgres(conn) else "?"
        lock_clause = " FOR UPDATE" if is_postgres(conn) else ""
        cursor.execute(f"SELECT status, items FROM orders WHERE id = {placeholder}{lock_clause}", (order_id,))
        row = cursor.fetchone()
        if not row:
            return False
        current = dict(row) if isinstance(row, dict) else dict(zip([column[0] for column in cursor.description], row))
        if current.get("status") == status:
            return True
        if status == "cancelled" and current.get("status") != "cancelled":
            items = current.get("items") or []
            if isinstance(items, str):
                items = json.loads(items)
            for item in items:
                product_id = item.get("product_id")
                quantity = int(item.get("quantity", 0))
                if product_id and quantity > 0:
                    cursor.execute(
                        f"SELECT stockquantity, name FROM products WHERE id = {placeholder}",
                        (product_id,),
                    )
                    stock_row = cursor.fetchone()
                    if isinstance(stock_row, dict):
                        stock_quantity = stock_row["stockquantity"]
                        product_name = stock_row["name"]
                    else:
                        stock_quantity = stock_row[0] if stock_row else None
                        product_name = stock_row[1] if stock_row else "Deleted product"
                    if stock_quantity is None:
                        continue
                    previous_quantity = int(stock_quantity)
                    new_quantity = previous_quantity + quantity
                    cursor.execute(
                        f"UPDATE products SET stockquantity = {placeholder} WHERE id = {placeholder}",
                        (new_quantity, product_id),
                    )
                    cursor.execute(
                        f"""
                        INSERT INTO inventory_movements
                            (id, product_id, product_name, movement_type, quantity, previous_quantity, new_quantity, reason, reference_id, created_by)
                        VALUES ({placeholder}, {placeholder}, {placeholder}, 'return', {placeholder}, {placeholder}, {placeholder}, {placeholder}, {placeholder}, 'system')
                        """,
                        (str(uuid.uuid4()), product_id, product_name, quantity, previous_quantity, new_quantity, "Order cancellation", order_id),
                    )
            cursor.execute(
                f"SELECT customer_id FROM orders WHERE id = {placeholder}",
                (order_id,),
            )
            customer_row = cursor.fetchone()
            customer_id = customer_row["customer_id"] if isinstance(customer_row, dict) else customer_row[0]
            cursor.execute(
                f"SELECT points FROM customer_loyalty_transactions WHERE order_id = {placeholder} AND customer_id = {placeholder} AND transaction_type = 'redeem'",
                (order_id, customer_id),
            )
            redemption = cursor.fetchone()
            if redemption:
                refunded_points = int(redemption["points"] if isinstance(redemption, dict) else redemption[0])
                cursor.execute(
                    f"UPDATE customer_loyalty_accounts SET points = points + {placeholder}, updated_at = CURRENT_TIMESTAMP WHERE customer_id = {placeholder}",
                    (refunded_points, customer_id),
                )
                cursor.execute(
                    f"INSERT INTO customer_loyalty_transactions (id, customer_id, order_id, transaction_type, points) VALUES ({placeholder}, {placeholder}, {placeholder}, 'refund', {placeholder})",
                    (str(uuid.uuid4()), customer_id, order_id, refunded_points),
                )
        cursor.execute(
            f"UPDATE orders SET status = {placeholder}, updated_at = CURRENT_TIMESTAMP WHERE id = {placeholder}",
            (status, order_id),
        )
        affected = cursor.rowcount
        if affected:
            cursor.execute(
                f"INSERT INTO order_status_history (id, order_id, status, changed_at) VALUES ({placeholder}, {placeholder}, {placeholder}, CURRENT_TIMESTAMP)",
                (str(uuid.uuid4()), order_id, status),
            )
        conn.commit()
        return affected > 0
    except Exception as e:
        print(f"Database update order status error: {e}")
        conn.rollback()
        raise
    finally:
        cursor.close()
        conn.close()


# Earnings Operations
def fetch_earnings_by_rider(rider_id: str, start_date: Optional[str] = None, end_date: Optional[str] = None) -> List[Dict[str, Any]]:
    """Fetch earnings for a rider, optionally filtered by date range."""
    conn = get_connection()
    cursor = get_cursor(conn)
    
    sql = "SELECT * FROM rider_earnings WHERE rider_id = ?"
    params = [rider_id]
    
    if start_date:
        sql += " AND earned_at >= ?"
        params.append(start_date)
    if end_date:
        sql += " AND earned_at <= ?"
        params.append(end_date)
        
    sql += " ORDER BY earned_at DESC"
    
    if is_postgres(conn):
        sql = sql.replace("?", "%s")
        
    try:
        cursor.execute(sql, params)
        rows = cursor.fetchall()
        return [dict(row) for row in rows]
    except Exception as e:
        print(f"Database fetch earnings by rider error: {e}")
        raise RuntimeError("Could not fetch rider earnings.") from e
    finally:
        cursor.close()
        conn.close()

def save_earning(earning: Dict[str, Any]) -> Dict[str, Any]:
    """Create a new earning record."""
    conn = get_connection()
    cursor = get_cursor(conn)

def save_rider_location(location: Dict[str, Any]) -> Dict[str, Any]:
    """Save rider GPS location."""
    conn = get_connection()
    cursor = get_cursor(conn)
    
    try:
        if is_postgres(conn):
            cursor.execute("""
                INSERT INTO rider_location (rider_id, latitude, longitude, heading, speed, accuracy, battery_level)
                VALUES (%(rider_id)s, %(latitude)s, %(longitude)s, %(heading)s, %(speed)s, %(accuracy)s, %(battery_level)s)
                RETURNING id, created_at
            """, location)
            row = cursor.fetchone()
            if row:
                location['id'] = row[0]
                location['created_at'] = row[1]
        else:
            import uuid
            location['id'] = str(uuid.uuid4())
            cursor.execute("""
                INSERT INTO rider_location (id, rider_id, latitude, longitude, heading, speed, accuracy, battery_level)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                location['id'], location['rider_id'], location['latitude'], location['longitude'],
                location.get('heading'), location.get('speed'), location.get('accuracy'), location.get('battery_level')
            ))
        
        conn.commit()
        return location
    except Exception as e:
        print(f"Database save rider location error: {e}")
        conn.rollback()
        return location
    finally:
        cursor.close()
        conn.close()

def fetch_latest_rider_location(rider_id: str) -> Optional[Dict[str, Any]]:
    """Fetch the latest location for a rider."""
    conn = get_connection()
    cursor = get_cursor(conn)
    
    try:
        sql = "SELECT * FROM rider_location WHERE rider_id = ? ORDER BY created_at DESC LIMIT 1"
        if is_postgres(conn):
            sql = sql.replace("?", "%s")
        
        cursor.execute(sql, (rider_id,))
        row = cursor.fetchone()
        
        if not row:
            return None
        
        if isinstance(row, dict):
            return dict(row)
        else:
            columns = [column[0] for column in cursor.description]
            return dict(zip(columns, row))
    except Exception as e:
        print(f"Database fetch rider location error: {e}")
        return None
    finally:
        cursor.close()
        conn.close()

def fetch_rider_location_history(rider_id: str, limit: int = 100) -> List[Dict[str, Any]]:
    """Fetch location history for a rider."""
    conn = get_connection()
    cursor = get_cursor(conn)
    
    try:
        sql = f"SELECT * FROM rider_location WHERE rider_id = ? ORDER BY created_at DESC LIMIT {limit}"
        if is_postgres(conn):
            sql = sql.replace("?", "%s")
        
        cursor.execute(sql, (rider_id,))
        rows = cursor.fetchall()
        
        if isinstance(rows, list) and len(rows) > 0 and isinstance(rows[0], dict):
            return [dict(row) for row in rows]
        else:
            columns = [column[0] for column in cursor.description]
            return [dict(zip(columns, row)) for row in rows]
    except Exception as e:
        print(f"Database fetch rider location history error: {e}")
        return []
    finally:
        cursor.close()
        conn.close()

def save_earning(earning: Dict[str, Any]) -> Dict[str, Any]:
    """Create a new earning record."""
    conn = get_connection()
    cursor = get_cursor(conn)
    try:
        if is_postgres(conn):
            cursor.execute("""
            INSERT INTO rider_earnings (id, rider_id, order_id, delivery_fee)
            VALUES (%(id)s, %(rider_id)s, %(order_id)s, %(delivery_fee)s)
            """, earning)
        else:
            cursor.execute("""
            INSERT INTO rider_earnings (id, rider_id, order_id, delivery_fee)
            VALUES (?, ?, ?, ?)
            """, (earning["id"], earning["rider_id"], earning["order_id"], earning["delivery_fee"]))
        
        # Update rider total earnings
        cursor.execute("""
            UPDATE rider_credentials 
            SET total_earnings = total_earnings + ?, updated_at = CURRENT_TIMESTAMP 
            WHERE id = ?
        """, (earning["delivery_fee"], earning["rider_id"]))
        
        conn.commit()
        return earning
    except Exception as e:
        print(f"Database save earning error: {e}")
        conn.rollback()
        return earning
    finally:
        cursor.close()
        conn.close()

def save_delivery_rating(rating: Dict[str, Any]) -> Dict[str, Any]:
    conn = get_connection()
    cursor = get_cursor(conn)
    try:
        sql = """
            INSERT INTO delivery_ratings (order_id, customer_id, rider_id, rating, review, created_at)
            VALUES (?, ?, ?, ?, ?, ?)
            ON CONFLICT(order_id) DO UPDATE SET
                rating = excluded.rating,
                review = excluded.review,
                created_at = excluded.created_at
        """
        if is_postgres(conn):
            sql = sql.replace('?', '%s').replace('excluded.', 'EXCLUDED.')
        cursor.execute(sql, (
            rating['order_id'], rating['customer_id'], rating.get('rider_id'),
            rating['rating'], rating.get('review'), rating['created_at']
        ))
        conn.commit()
        return rating
    finally:
        conn.close()


def fetch_delivery_rating(order_id: str) -> Optional[Dict[str, Any]]:
    conn = get_connection()
    cursor = get_cursor(conn)
    try:
        placeholder = '%s' if is_postgres(conn) else '?'
        cursor.execute(f"SELECT * FROM delivery_ratings WHERE order_id = {placeholder}", (order_id,))
        row = cursor.fetchone()
        return dict(row) if row else None
    finally:
        conn.close()
