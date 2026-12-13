"""
One-time, idempotent SQLite-to-PostgreSQL migration utility for BKL Association.
Reads from local SQLite (never modifying or deleting source rows) and inserts into
PostgreSQL configured via DATABASE_URL or POSTGRES_URL.

Usage:
  set DATABASE_URL=postgresql://user:pass@host:5432/dbname?sslmode=require
  python scripts/migrate_sqlite_to_postgres.py
"""

import os
from pathlib import Path
import sqlite3
import sys

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if ROOT_DIR not in sys.path:
    sys.path.insert(0, ROOT_DIR)

import db  # noqa: E402


def migrate(sqlite_path=None):
    pg_url = db._resolve_database_url()
    if not pg_url:
        raise RuntimeError(
            "DATABASE_URL or POSTGRES_URL is not configured. Aborting without changes."
        )

    source_path = db._resolve_db_path(sqlite_path)
    if not os.path.exists(source_path):
        raise FileNotFoundError(f"Source SQLite database not found: {source_path}")

    # Initialize target PostgreSQL schema cleanly
    db.init_db()

    src = sqlite3.connect(f"{Path(source_path).resolve().as_uri()}?mode=ro", uri=True)
    src.row_factory = sqlite3.Row

    try:
        enquiries = src.execute("SELECT * FROM enquiries ORDER BY id ASC").fetchall()
        admins = src.execute("SELECT * FROM admin_users ORDER BY id ASC").fetchall()
    finally:
        src.close()

    copied_enq = 0
    copied_adm = 0

    with db.get_connection() as dst:
        if not dst.is_pg:
            raise RuntimeError("Target connection is not PostgreSQL.")

        for row in enquiries:
            cur = dst.execute(
                """
                INSERT INTO enquiries (
                    reference_id, applicant_name, mobile, email, loan_product,
                    loan_amount, employment_type, monthly_income, existing_emi,
                    city, property_details_json, existing_loan_details_json,
                    status, additional_notes, admin_notes, source, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT (reference_id) DO NOTHING
                """,
                (
                    row["reference_id"],
                    row["applicant_name"],
                    row["mobile"],
                    row["email"],
                    row["loan_product"],
                    row["loan_amount"],
                    row["employment_type"],
                    row["monthly_income"],
                    row["existing_emi"],
                    row["city"],
                    row["property_details_json"],
                    row["existing_loan_details_json"],
                    row["status"],
                    row["additional_notes"],
                    row["admin_notes"],
                    row["source"],
                    row["created_at"],
                    row["updated_at"],
                ),
            )
            copied_enq += max(0, cur.rowcount or 0)

        for adm in admins:
            cur = dst.execute(
                """
                INSERT INTO admin_users (username, password_hash, created_at)
                VALUES (?, ?, ?)
                ON CONFLICT (username) DO NOTHING
                """,
                (adm["username"], adm["password_hash"], adm["created_at"]),
            )
            copied_adm += max(0, cur.rowcount or 0)

    print(
        f"Migration complete. Enquiries: {copied_enq}/{len(enquiries)} inserted; "
        f"Admin users: {copied_adm}/{len(admins)} inserted."
    )


if __name__ == "__main__":
    migrate()
