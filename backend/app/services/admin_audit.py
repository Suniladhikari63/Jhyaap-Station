import json
import uuid

from app.db.database import get_connection, is_postgres


def record_admin_audit(admin, action, entity_type, entity_id, details=None):
    """Persist a non-sensitive summary of an admin mutation."""
    conn = get_connection()
    cursor = conn.cursor()
    placeholder = "%s" if is_postgres(conn) else "?"
    details_param = f"{placeholder}::jsonb" if is_postgres(conn) else placeholder
    try:
        cursor.execute(
            f"""
            INSERT INTO admin_audit_log
                (id, actor_id, actor_name, action, entity_type, entity_id, details)
            VALUES ({placeholder}, {placeholder}, {placeholder}, {placeholder}, {placeholder}, {placeholder}, {details_param})
            """,
            (
                str(uuid.uuid4()),
                admin.get("id"),
                admin.get("name") or admin.get("email") or "Admin",
                action,
                entity_type,
                entity_id,
                json.dumps(details or {}),
            ),
        )
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        cursor.close()
        conn.close()
