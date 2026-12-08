from app.db.database import get_connection, fetch_all_orders

orders = fetch_all_orders()
print(f'Orders in SQLite database: {len(orders)}')
for o in orders:
    print(f'Order {o.get("order_number", "N/A")}: Customer ID: {o.get("customer_id", "N/A")} - {o.get("customer_name", "Unknown")} - Rs {o.get("total", 0)} - {o.get("created_at", "N/A")} - Status: {o.get("status", "N/A")}')
