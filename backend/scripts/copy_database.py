"""Copies Moxie's data from one PostgreSQL database to another, then checks the copy.

Usage (from backend/, with both URLs in the environment, never on the command line):

    SOURCE_DATABASE_URL=... TARGET_DATABASE_URL=... python scripts/copy_database.py [--verify-only]

The target must already have the schema (run `alembic upgrade <the source's revision>` against
it first). Rows are upserted in foreign-key order: new ids are inserted and existing ones
overwritten with the source's values (such as the built-in activities the migrations seed), so
running it again later also carries over rows added or edited since, though not deletions.
Only columns both databases have are copied. Prints table names and counts only, never data or
credentials.
"""

import os
import sys

import psycopg

# Parents before children.
TABLES = (
    "users", "activity_types", "check_ins", "activity_logs", "widget_tokens", "refresh_tokens",
    "user_hidden_activity_type",
)
# Primary key of each table, for upserts and ordering; "id" unless listed.
KEYS = {"user_hidden_activity_type": ("user_id", "activity_type_id")}


def key(table: str) -> str:
    return ", ".join(KEYS.get(table, ("id",)))


def columns(conn: psycopg.Connection, table: str) -> list[str]:
    rows = conn.execute(
        "SELECT column_name FROM information_schema.columns"
        " WHERE table_schema = 'public' AND table_name = %s ORDER BY ordinal_position",
        (table,),
    ).fetchall()
    return [r[0] for r in rows]


def fingerprint(conn: psycopg.Connection, table: str, cols: list[str]) -> tuple[int, str]:
    """Row count and an md5 over every row's values, in primary key order."""
    row = ", ".join(cols)
    count, digest = conn.execute(
        f"SELECT count(*), md5(coalesce(string_agg(ROW({row})::text, '|' ORDER BY {key(table)}), ''))"
        f" FROM {table}"
    ).fetchone()
    return count, digest


def revision(conn: psycopg.Connection) -> str | None:
    row = conn.execute("SELECT version_num FROM alembic_version").fetchone()
    return row[0] if row else None


def main() -> int:
    verify_only = "--verify-only" in sys.argv
    source_url, target_url = os.environ["SOURCE_DATABASE_URL"], os.environ["TARGET_DATABASE_URL"]
    with psycopg.connect(source_url) as source, psycopg.connect(target_url) as target:
        print(f"schema revision: source {revision(source)}, target {revision(target)}")
        plan = []
        for table in TABLES:
            source_cols, target_cols = columns(source, table), columns(target, table)
            if not source_cols:
                print(f"source has no table {table} (an older schema): skipped")
                continue
            if not target_cols:
                print(f"target has no table {table}: run the migrations on it first")
                return 1
            plan.append((table, [c for c in source_cols if c in target_cols]))

        if not verify_only:
            with target.transaction():
                for table, cols in plan:
                    names = ", ".join(cols)
                    placeholders = ", ".join(["%s"] * len(cols))
                    rows = source.execute(f"SELECT {names} FROM {table} ORDER BY {key(table)}").fetchall()
                    keys = KEYS.get(table, ("id",))
                    updates = ", ".join(f"{c} = EXCLUDED.{c}" for c in cols if c not in keys)
                    with target.cursor() as cur:
                        cur.executemany(
                            f"INSERT INTO {table} ({names}) VALUES ({placeholders})"
                            f" ON CONFLICT ({key(table)}) DO UPDATE SET {updates}",
                            rows,
                        )
                    print(f"{table}: {len(rows)} rows read from source")

        ok = True
        for table, cols in plan:
            s_count, s_digest = fingerprint(source, table, cols)
            t_count, t_digest = fingerprint(target, table, cols)
            same = s_count == t_count and s_digest == t_digest
            ok &= same
            print(f"{table}: source {s_count}, target {t_count} -> {'identical' if same else 'DIFFERENT'}")
        print("ALL TABLES IDENTICAL" if ok else "MISMATCH: do not switch over")
        return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
