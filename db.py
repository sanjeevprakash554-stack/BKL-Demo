"""
Dual-Backend Persistence Layer (SQLite for local dev, PostgreSQL for Vercel/cloud hosting).
All SQL queries use parameterized placeholders to prevent SQL injection.
"""

from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
import json
import os
import secrets
import sqlite3
import string
from werkzeug.security import generate_password_hash, check_password_hash

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DEFAULT_DB_PATH = os.environ.get("BKL_DB_PATH") or os.path.join(BASE_DIR, "bkl_enquiries.db")

ALLOWED_PRODUCTS = (
    "Home Loan",
    "Loan Against Property",
    "Personal Loan",
    "Home Loan Balance Transfer",
    "LAP Balance Transfer",
    "Commercial Property Purchase",
    "Commercial Mortgage",
    "General Contact",
)

ALLOWED_STATUSES = (
    "New",
    "Contacted",
    "Follow-up",
    "In Progress",
    "Converted",
    "Closed",
)


def _utc_now_iso():
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def _resolve_database_url(db_path=None):
    """Return normalized PostgreSQL URL when configured (unless explicit SQLite db_path is passed)."""
    if db_path:
        return ""
    raw = (
        os.environ.get("DATABASE_URL_POOLED")
        or os.environ.get("DATABASE_URL")
        or os.environ.get("POSTGRES_URL")
        or ""
    ).strip()
    if raw.startswith("postgres://"):
        raw = "postgresql://" + raw[len("postgres://") :]
    return raw


def _is_postgres(db_path=None):
    return bool(_resolve_database_url(db_path))


def _resolve_db_path(db_path=None):
    return db_path or os.environ.get("BKL_DB_PATH") or DEFAULT_DB_PATH


class _CompatConnection:
    """Thin adapter normalizing SQLite (?) and PostgreSQL (%s) parameterized execution."""

    def __init__(self, conn, is_pg=False):
        self._conn = conn
        self.is_pg = is_pg

    def execute(self, sql, params=()):
        prepared = sql.replace("?", "%s") if self.is_pg else sql
        return self._conn.execute(prepared, params)


@contextmanager
def get_connection(db_path=None):
    pg_url = _resolve_database_url(db_path)
    if pg_url:
        import psycopg
        from psycopg.rows import dict_row

        conn = psycopg.connect(
            pg_url,
            row_factory=dict_row,
            connect_timeout=10,
            prepare_threshold=None,
        )
        try:
            yield _CompatConnection(conn, is_pg=True)
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()
        return

    path = _resolve_db_path(db_path)
    parent = os.path.dirname(os.path.abspath(path))
    if parent and not os.path.exists(parent):
        os.makedirs(parent, exist_ok=True)
    conn = sqlite3.connect(path, timeout=10.0)
    conn.row_factory = sqlite3.Row
    try:
        conn.execute("PRAGMA journal_mode=WAL;")
        conn.execute("PRAGMA foreign_keys=ON;")
        yield _CompatConnection(conn, is_pg=False)
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db(db_path=None):
    """Create enquiries, admin_users, and revoked_tokens tables and indexes if absent."""
    with get_connection(db_path) as conn:
        pk_def = "SERIAL PRIMARY KEY" if conn.is_pg else "INTEGER PRIMARY KEY AUTOINCREMENT"
        float_def = "DOUBLE PRECISION" if conn.is_pg else "REAL"
        conn.execute(
            f"""
            CREATE TABLE IF NOT EXISTS enquiries (
                id {pk_def},
                reference_id TEXT NOT NULL UNIQUE,
                applicant_name TEXT NOT NULL,
                mobile TEXT NOT NULL,
                email TEXT NOT NULL DEFAULT '',
                loan_product TEXT NOT NULL,
                loan_amount TEXT NOT NULL DEFAULT '',
                employment_type TEXT NOT NULL DEFAULT '',
                monthly_income TEXT NOT NULL DEFAULT '',
                existing_emi TEXT NOT NULL DEFAULT '',
                city TEXT NOT NULL DEFAULT '',
                property_details_json TEXT NOT NULL DEFAULT '{{}}',
                existing_loan_details_json TEXT NOT NULL DEFAULT '{{}}',
                status TEXT NOT NULL DEFAULT 'New',
                additional_notes TEXT NOT NULL DEFAULT '',
                admin_notes TEXT NOT NULL DEFAULT '',
                source TEXT NOT NULL DEFAULT 'website',
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
            """
        )
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_enquiries_mobile_product ON enquiries (mobile, loan_product, created_at)"
        )
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_enquiries_status ON enquiries (status, created_at)"
        )
        conn.execute(
            f"""
            CREATE TABLE IF NOT EXISTS admin_users (
                id {pk_def},
                username TEXT NOT NULL UNIQUE,
                password_hash TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
            """
        )
        conn.execute(
            f"""
            CREATE TABLE IF NOT EXISTS revoked_tokens (
                token_jti TEXT PRIMARY KEY,
                expires_at {float_def} NOT NULL
            )
            """
        )
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_revoked_tokens_exp ON revoked_tokens (expires_at)"
        )


def generate_reference_id(conn=None):
    """Generate a unique human-friendly reference ID such as BKL-20261212-A7K9M2."""
    alphabet = string.ascii_uppercase + string.digits
    date_part = datetime.now(timezone.utc).strftime("%Y%m%d")
    for _ in range(10):
        rand_part = "".join(secrets.choice(alphabet) for _ in range(6))
        ref_id = f"BKL-{date_part}-{rand_part}"
        if conn is None:
            return ref_id
        exists = conn.execute(
            "SELECT 1 FROM enquiries WHERE reference_id = ? LIMIT 1", (ref_id,)
        ).fetchone()
        if not exists:
            return ref_id
    return f"BKL-{date_part}-{secrets.token_hex(4).upper()}"


def find_recent_duplicate(mobile, loan_product, window_minutes=15, db_path=None):
    """Return recent reference_id if identical mobile + product was submitted recently."""
    cutoff = (datetime.now(timezone.utc) - timedelta(minutes=window_minutes)).replace(microsecond=0).isoformat()
    with get_connection(db_path) as conn:
        row = conn.execute(
            """
            SELECT reference_id, created_at
            FROM enquiries
            WHERE mobile = ? AND loan_product = ? AND created_at >= ?
            ORDER BY id DESC
            LIMIT 1
            """,
            (mobile, loan_product, cutoff),
        ).fetchone()
        return dict(row) if row else None


def create_enquiry(record, db_path=None):
    """Persist a validated enquiry record and return its public confirmation metadata."""
    now_iso = _utc_now_iso()
    prop_json = json.dumps(record.get("property_details") or {}, ensure_ascii=False)
    existing_json = json.dumps(record.get("existing_loan_details") or {}, ensure_ascii=False)
    status = record.get("status") if record.get("status") in ALLOWED_STATUSES else "New"

    with get_connection(db_path) as conn:
        ref_id = generate_reference_id(conn)
        conn.execute(
            """
            INSERT INTO enquiries (
                reference_id, applicant_name, mobile, email, loan_product,
                loan_amount, employment_type, monthly_income, existing_emi,
                city, property_details_json, existing_loan_details_json,
                status, additional_notes, admin_notes, source, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                ref_id,
                record["applicant_name"],
                record["mobile"],
                record.get("email", ""),
                record["loan_product"],
                str(record.get("loan_amount", "")),
                record.get("employment_type", ""),
                str(record.get("monthly_income", "")),
                str(record.get("existing_emi", "")),
                record.get("city", ""),
                prop_json,
                existing_json,
                status,
                record.get("additional_notes", ""),
                "",
                record.get("source", "website"),
                now_iso,
                now_iso,
            ),
        )

    return {
        "reference_id": ref_id,
        "status": status,
        "loan_product": record["loan_product"],
        "created_at": now_iso,
    }


def _row_to_enquiry_dict(row):
    item = dict(row)
    try:
        item["property_details"] = json.loads(item.pop("property_details_json", "{}") or "{}")
    except ValueError:
        item["property_details"] = {}
    try:
        item["existing_loan_details"] = json.loads(item.pop("existing_loan_details_json", "{}") or "{}")
    except ValueError:
        item["existing_loan_details"] = {}
    return item


def list_enquiries(status=None, product=None, search=None, limit=100, offset=0, db_path=None):
    """Query enquiries with optional filters for protected admin endpoints."""
    clauses = []
    params = []

    if status and status in ALLOWED_STATUSES:
        clauses.append("status = ?")
        params.append(status)

    if product and product in ALLOWED_PRODUCTS:
        clauses.append("loan_product = ?")
        params.append(product)

    with get_connection(db_path) as conn:
        if search:
            like_op = "ILIKE" if conn.is_pg else "LIKE"
            like_term = f"%{search.strip()}%"
            clauses.append(f"(reference_id {like_op} ? OR applicant_name {like_op} ? OR mobile {like_op} ? OR city {like_op} ?)")
            params.extend([like_term, like_term, like_term, like_term])

        where_sql = ("WHERE " + " AND ".join(clauses)) if clauses else ""
        safe_limit = max(1, min(int(limit or 100), 500))
        safe_offset = max(0, int(offset or 0))

        rows = conn.execute(
            f"""
            SELECT * FROM enquiries
            {where_sql}
            ORDER BY id DESC
            LIMIT ? OFFSET ?
            """,
            (*params, safe_limit, safe_offset),
        ).fetchall()
        total_row = conn.execute(
            f"SELECT COUNT(*) AS cnt FROM enquiries {where_sql}",
            tuple(params),
        ).fetchone()
    return {
        "items": [_row_to_enquiry_dict(r) for r in rows],
        "total": total_row["cnt"] if total_row else 0,
        "limit": safe_limit,
        "offset": safe_offset,
    }


def get_enquiry_stats(db_path=None):
    """Return aggregate counts grouped by status and loan product."""
    with get_connection(db_path) as conn:
        total_row = conn.execute("SELECT COUNT(*) AS cnt FROM enquiries").fetchone()
        status_rows = conn.execute(
            "SELECT status, COUNT(*) AS cnt FROM enquiries GROUP BY status"
        ).fetchall()
        product_rows = conn.execute(
            "SELECT loan_product, COUNT(*) AS cnt FROM enquiries GROUP BY loan_product"
        ).fetchall()

    return {
        "total": total_row["cnt"] if total_row else 0,
        "by_status": {r["status"]: r["cnt"] for r in status_rows},
        "by_product": {r["loan_product"]: r["cnt"] for r in product_rows},
    }


def update_enquiry_status(reference_id, new_status, admin_notes=None, db_path=None):
    """Update enquiry status and optional admin note for a given reference ID."""
    if new_status not in ALLOWED_STATUSES:
        raise ValueError(f"Unsupported enquiry status: {new_status}")

    now_iso = _utc_now_iso()
    with get_connection(db_path) as conn:
        if admin_notes is not None:
            cur = conn.execute(
                """
                UPDATE enquiries
                SET status = ?, admin_notes = ?, updated_at = ?
                WHERE reference_id = ?
                """,
                (new_status, admin_notes, now_iso, reference_id),
            )
        else:
            cur = conn.execute(
                """
                UPDATE enquiries
                SET status = ?, updated_at = ?
                WHERE reference_id = ?
                """,
                (new_status, now_iso, reference_id),
            )
        if cur.rowcount == 0:
            return None
        row = conn.execute(
            "SELECT * FROM enquiries WHERE reference_id = ?",
            (reference_id,),
        ).fetchone()
    return _row_to_enquiry_dict(row) if row else None


def bootstrap_admin_from_env(username, password, db_path=None):
    """Upsert admin account hash when ADMIN_USERNAME and ADMIN_PASSWORD are configured."""
    if not username or not password:
        return False
    pw_hash = generate_password_hash(password)
    now_iso = _utc_now_iso()
    with get_connection(db_path) as conn:
        conn.execute(
            """
            INSERT INTO admin_users (username, password_hash, created_at)
            VALUES (?, ?, ?)
            ON CONFLICT(username) DO UPDATE SET password_hash = excluded.password_hash
            """,
            (username.strip(), pw_hash, now_iso),
        )
    return True


def verify_admin_credentials(username, password, db_path=None):
    """Check submitted admin credentials against hashed records in admin_users."""
    if not username or not password:
        return False
    with get_connection(db_path) as conn:
        row = conn.execute(
            "SELECT password_hash FROM admin_users WHERE username = ?",
            (username.strip(),),
        ).fetchone()
    if not row:
        return False
    return check_password_hash(row["password_hash"], password)


def revoke_token(token_jti, expires_at, db_path=None):
    """Persist a logged-out admin token JTI and prune expired records."""
    if not token_jti:
        return False
    now_ts = datetime.now(timezone.utc).timestamp()
    with get_connection(db_path) as conn:
        conn.execute("DELETE FROM revoked_tokens WHERE expires_at <= ?", (now_ts,))
        conn.execute(
            """
            INSERT INTO revoked_tokens (token_jti, expires_at)
            VALUES (?, ?)
            ON CONFLICT(token_jti) DO UPDATE SET expires_at = excluded.expires_at
            """,
            (str(token_jti), float(expires_at)),
        )
    return True


def is_token_revoked(token_jti, db_path=None):
    """Check whether an admin token JTI has been revoked."""
    if not token_jti:
        return True
    with get_connection(db_path) as conn:
        row = conn.execute(
            "SELECT 1 FROM revoked_tokens WHERE token_jti = ? LIMIT 1",
            (str(token_jti),),
        ).fetchone()
    return row is not None


def prune_expired_revoked_tokens(db_path=None):
    """Delete expired revocation entries from revoked_tokens."""
    now_ts = datetime.now(timezone.utc).timestamp()
    with get_connection(db_path) as conn:
        cur = conn.execute("DELETE FROM revoked_tokens WHERE expires_at <= ?", (now_ts,))
    return cur.rowcount


def check_db_health(db_path=None):
    """Verify database connectivity cleanly for /api/health."""
    with get_connection(db_path) as conn:
        row = conn.execute("SELECT 1 AS ok").fetchone()
    return bool(row and row["ok"] == 1)

