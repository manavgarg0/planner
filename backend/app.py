"""Planner backend.

One request handler, `handle()`, shared by:
  * backend/server.py  — local use on your own computer (SQLite file, no login needed)
  * api/index.py       — the hosted version on Vercel (Postgres, sign-in required)

Which database is used depends on the environment:
  DATABASE_URL (or POSTGRES_URL) set  -> Postgres
  otherwise                           -> SQLite file at data/planner.db

Accounts. Every row belongs to one user, and every query is limited to the signed-in user.
  GOOGLE_CLIENT_ID + GOOGLE_CLIENT_SECRET  -> "Continue with Google"; each Google account gets its own planner
  PLANNER_PASSWORD                         -> a password that opens the owner's planner
  neither                                  -> no login (your own computer); everything belongs to the owner
On Vercel one of the first two is mandatory: without it every request is refused, so a
deployment is never left open by accident.

The owner's planner is the one that existed before accounts were added. OWNER_EMAIL names the
Google account that it belongs to.
"""
import base64
import datetime
import hashlib
import hmac
import json
import os
import re
import secrets
import sqlite3
import sys
import threading
import time
import urllib.request
from contextlib import contextmanager
from pathlib import Path
from urllib.parse import parse_qs, urlencode, urlparse

ROOT = Path(__file__).resolve().parent.parent
DATABASE_URL = os.environ.get("DATABASE_URL") or os.environ.get("POSTGRES_URL") or ""
SQLITE_PATH = Path(os.environ.get("PLANNER_DB") or ROOT / "data" / "planner.db")
PASSWORD = os.environ.get("PLANNER_PASSWORD") or ""
SESSION_SECRET = os.environ.get("SESSION_SECRET") or ""
GOOGLE_CLIENT_ID = (os.environ.get("GOOGLE_CLIENT_ID") or "").strip()
GOOGLE_CLIENT_SECRET = (os.environ.get("GOOGLE_CLIENT_SECRET") or "").strip()
OWNER_EMAIL = (os.environ.get("OWNER_EMAIL") or "").strip().lower()
# Optional guest list. Empty means anyone with a Google account may sign in.
ALLOWED_EMAILS = {e.lower() for e in re.split(r"[,;\s]+", os.environ.get("ALLOWED_EMAILS") or "") if e}
ON_VERCEL = bool(os.environ.get("VERCEL"))
USE_PG = bool(DATABASE_URL)
GOOGLE = bool(GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET)
GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"
GOOGLE_CALLBACK = "/api/auth/google/callback"   # register this address, after your site's, in Google Cloud Console

SESSION_COOKIE = "planner_session"
OAUTH_COOKIE = "planner_oauth"
SESSION_DAYS = 30
MAX_BODY = 6 * 1024 * 1024
LOGIN_WINDOW = 15 * 60          # seconds
LOGIN_MAX_PER_IP = 8            # wrong passwords allowed per address in the window
LOGIN_MAX_TOTAL = 60            # and across all addresses

# --------------------------------------------------------------------------- schema
# {pk} {ref} {real} {now} {owner} are filled in per database (see schema_sql).
SCHEMA = """
CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT
);
CREATE TABLE IF NOT EXISTS users (
  id {pk},
  email TEXT UNIQUE,
  google_sub TEXT UNIQUE,
  name TEXT,
  created_at TEXT DEFAULT {now},
  last_login TEXT
);
CREATE TABLE IF NOT EXISTS settings (
  id {pk},
  {owner}
  key TEXT NOT NULL,
  value TEXT,
  created_at TEXT DEFAULT {now},
  UNIQUE (user_id, key)
);
CREATE TABLE IF NOT EXISTS goals (
  id {pk},
  {owner}
  title TEXT NOT NULL,
  area TEXT DEFAULT 'Personal',
  description TEXT,
  why TEXT,
  status TEXT DEFAULT 'active',
  sort INTEGER DEFAULT 0,
  year INTEGER,
  created_at TEXT DEFAULT {now}
);
CREATE TABLE IF NOT EXISTS key_results (
  id {pk},
  {owner}
  goal_id {ref} NOT NULL REFERENCES goals(id) ON DELETE CASCADE,
  quarter INTEGER DEFAULT 1,
  title TEXT NOT NULL,
  target {real} DEFAULT 1,
  current {real} DEFAULT 0,
  unit TEXT,
  created_at TEXT DEFAULT {now}
);
CREATE TABLE IF NOT EXISTS tasks (
  id {pk},
  {owner}
  title TEXT NOT NULL,
  notes TEXT,
  due_date TEXT,
  priority INTEGER DEFAULT 2,
  status TEXT DEFAULT 'todo',
  area TEXT DEFAULT 'Personal',
  goal_id {ref} REFERENCES goals(id) ON DELETE SET NULL,
  done_at TEXT,
  due_time TEXT,
  repeat TEXT,
  sort {real},
  created_at TEXT DEFAULT {now}
);
CREATE TABLE IF NOT EXISTS events (
  id {pk},
  {owner}
  title TEXT NOT NULL,
  date TEXT NOT NULL,
  start_time TEXT,
  end_time TEXT,
  area TEXT DEFAULT 'Personal',
  notes TEXT,
  repeat TEXT,
  repeat_until TEXT,
  created_at TEXT DEFAULT {now}
);
CREATE TABLE IF NOT EXISTS habits (
  id {pk},
  {owner}
  name TEXT NOT NULL,
  area TEXT DEFAULT 'Health',
  target_per_week INTEGER DEFAULT 7,
  archived INTEGER DEFAULT 0,
  sort INTEGER DEFAULT 0,
  created_at TEXT DEFAULT {now}
);
CREATE TABLE IF NOT EXISTS habit_logs (
  id {pk},
  {owner}
  habit_id {ref} NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  created_at TEXT DEFAULT {now},
  UNIQUE (habit_id, date)
);
CREATE TABLE IF NOT EXISTS health_logs (
  id {pk},
  {owner}
  date TEXT NOT NULL,
  sleep_hours {real},
  water {real},
  workout_min {real},
  steps {real},
  weight {real},
  mood {real},
  energy {real},
  notes TEXT,
  created_at TEXT DEFAULT {now},
  UNIQUE (user_id, date)
);
CREATE TABLE IF NOT EXISTS journal (
  id {pk},
  {owner}
  date TEXT NOT NULL,
  top1 TEXT, top2 TEXT, top3 TEXT,
  highlight TEXT,
  gratitude TEXT,
  notes TEXT,
  created_at TEXT DEFAULT {now},
  UNIQUE (user_id, date)
);
CREATE TABLE IF NOT EXISTS transactions (
  id {pk},
  {owner}
  date TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'expense',
  category TEXT,
  amount {real} NOT NULL DEFAULT 0,
  description TEXT,
  account TEXT,
  created_at TEXT DEFAULT {now}
);
CREATE TABLE IF NOT EXISTS budgets (
  id {pk},
  {owner}
  category TEXT NOT NULL,
  type TEXT DEFAULT 'expense',
  monthly_amount {real} DEFAULT 0,
  created_at TEXT DEFAULT {now}
);
CREATE TABLE IF NOT EXISTS savings_goals (
  id {pk},
  {owner}
  name TEXT NOT NULL,
  target {real} DEFAULT 0,
  saved {real} DEFAULT 0,
  deadline TEXT,
  created_at TEXT DEFAULT {now}
);
CREATE TABLE IF NOT EXISTS clients (
  id {pk},
  {owner}
  name TEXT NOT NULL,
  company TEXT,
  email TEXT,
  phone TEXT,
  stage TEXT DEFAULT 'lead',
  value {real} DEFAULT 0,
  next_step TEXT,
  next_date TEXT,
  notes TEXT,
  created_at TEXT DEFAULT {now}
);
CREATE TABLE IF NOT EXISTS invoices (
  id {pk},
  {owner}
  client_id {ref} REFERENCES clients(id) ON DELETE SET NULL,
  number TEXT,
  amount {real} DEFAULT 0,
  issue_date TEXT,
  due_date TEXT,
  status TEXT DEFAULT 'draft',
  paid_date TEXT,
  created_at TEXT DEFAULT {now}
);
CREATE TABLE IF NOT EXISTS login_attempts (
  id {pk},
  ip TEXT,
  at {real} NOT NULL
);
"""


def schema_sql(pg):
    kinds = dict(pk="BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY", ref="BIGINT", real="DOUBLE PRECISION",
                 now="to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD HH24:MI:SS')") if pg else \
        dict(pk="INTEGER PRIMARY KEY AUTOINCREMENT", ref="INTEGER", real="REAL", now="CURRENT_TIMESTAMP")
    owner = "user_id %s NOT NULL REFERENCES users(id) ON DELETE CASCADE," % kinds["ref"]
    # Loading a planner reads every table "where user_id = me", so each table is indexed by owner.
    # (settings, health_logs and journal already are, through their UNIQUE (user_id, ...) rule.)
    indexes = "".join("CREATE INDEX IF NOT EXISTS idx_%s_user ON %s(user_id);\n" % (t, t)
                      for t in TABLES if "user_id" not in TABLES[t].get("unique", ()))
    return SCHEMA.format(owner=owner, **kinds) + indexes


# Whitelist of writable columns per table. Every SQL identifier we build comes from here.
# "unique" is the rule an upsert (save-or-update) is matched on.
TABLES = {
    "settings": {"cols": ["key", "value"], "unique": ["user_id", "key"]},
    "goals": {"cols": ["title", "area", "description", "why", "status", "sort", "year"]},
    "key_results": {"cols": ["goal_id", "quarter", "title", "target", "current", "unit"]},
    "tasks": {"cols": ["title", "notes", "due_date", "priority", "status", "area", "goal_id", "done_at", "due_time", "repeat", "sort"]},
    "events": {"cols": ["title", "date", "start_time", "end_time", "area", "notes", "repeat", "repeat_until"]},
    "habits": {"cols": ["name", "area", "target_per_week", "archived", "sort"]},
    "habit_logs": {"cols": ["habit_id", "date"], "unique": ["habit_id", "date"]},
    "health_logs": {
        "cols": ["date", "sleep_hours", "water", "workout_min", "steps", "weight", "mood", "energy", "notes"],
        "unique": ["user_id", "date"],
    },
    "journal": {"cols": ["date", "top1", "top2", "top3", "highlight", "gratitude", "notes"], "unique": ["user_id", "date"]},
    "transactions": {"cols": ["date", "type", "category", "amount", "description", "account"]},
    "budgets": {"cols": ["category", "type", "monthly_amount"]},
    "savings_goals": {"cols": ["name", "target", "saved", "deadline"]},
    "clients": {"cols": ["name", "company", "email", "phone", "stage", "value", "next_step", "next_date", "notes"]},
    "invoices": {"cols": ["client_id", "number", "amount", "issue_date", "due_date", "status", "paid_date"]},
}
TABLE_ORDER = list(TABLES)   # parents before children (matters for restore)
# Columns that point at another row: table -> [(column, table it points at, must it be filled in)].
# The row pointed at has to belong to the same user.
REFS = {
    "key_results": [("goal_id", "goals", True)],
    "tasks": [("goal_id", "goals", False)],
    "habit_logs": [("habit_id", "habits", True)],
    "invoices": [("client_id", "clients", False)],
}
PARENTS = {parent for refs in REFS.values() for _, parent, _ in refs}
# What is sent to the browser for each table. user_id never leaves the server.
OUT = {t: ", ".join(["id", "created_at"] + TABLES[t]["cols"]) for t in TABLES}


# --------------------------------------------------------------------------- database access
class SqliteDB:
    pg = False

    def __init__(self, path):
        self.conn = sqlite3.connect(str(path), timeout=10)
        self.conn.row_factory = sqlite3.Row
        self.conn.execute("PRAGMA foreign_keys = ON")

    def q(self, sql, params=()):
        cur = self.conn.execute(sql, list(params))
        return [dict(r) for r in cur.fetchall()] if cur.description else []

    def many(self, sql, rows):
        self.conn.executemany(sql, rows)

    def script(self, sql):
        for statement in sql.split(";"):   # one at a time, so it stays inside the open transaction
            if statement.strip():
                self.conn.execute(statement)

    @contextmanager
    def tx(self):
        yield   # a SQLite request is already one transaction


class PgDB:
    pg = True

    def __init__(self, conn):
        self.conn = conn

    def q(self, sql, params=()):
        cur = self.conn.execute(sql.replace("?", "%s"), list(params) or None)
        return cur.fetchall() if cur.description else []

    def many(self, sql, rows):
        if rows:
            self.conn.cursor().executemany(sql.replace("?", "%s"), rows)

    def script(self, sql):
        self.conn.execute(sql)

    def tx(self):
        return self.conn.transaction()


_lock = threading.RLock()
_pg_conn = None
_ready = False


def _pg_connect():
    import psycopg
    from psycopg.rows import dict_row
    # autocommit: an ordinary save is one statement and one trip to the database (a transaction
    # would add two more: BEGIN and COMMIT). Multi-statement work asks for a transaction with db.tx().
    # prepare_threshold=None: no server-side prepared statements, so pooled (PgBouncer) connections work.
    return psycopg.connect(DATABASE_URL, row_factory=dict_row, prepare_threshold=None, connect_timeout=15, autocommit=True)


def _drop_pg():
    global _pg_conn
    try:
        if _pg_conn is not None:
            _pg_conn.close()
    except Exception:
        pass
    _pg_conn = None


@contextmanager
def open_db():
    """A database handle for one request. SQLite: one transaction. Postgres: autocommit, see _pg_connect."""
    global _pg_conn, _ready
    if USE_PG:
        with _lock:   # one warm connection per server instance, one request at a time
            if _pg_conn is None or _pg_conn.closed:
                _pg_conn = _pg_connect()
            db = PgDB(_pg_conn)
            try:
                if not _ready:
                    with db.tx():
                        _prepare(db)
                    _ready = True
                yield db
            except BaseException:
                if _pg_conn is not None and (_pg_conn.closed or _pg_conn.broken):
                    _drop_pg()
                raise
    else:
        with _lock:
            if not _ready:
                SQLITE_PATH.parent.mkdir(parents=True, exist_ok=True)
                first = SqliteDB(SQLITE_PATH)
                try:
                    first.conn.execute("PRAGMA journal_mode = WAL")
                    first.conn.execute("BEGIN IMMEDIATE")   # set-up and upgrades are all or nothing
                    _prepare(first)
                    first.conn.commit()
                except BaseException:
                    first.conn.rollback()
                    raise
                finally:
                    first.conn.close()
                _ready = True
        db = SqliteDB(SQLITE_PATH)
        try:
            with db.conn:
                yield db
        finally:
            db.conn.close()


SCHEMA_VERSION = 4
# v4: to-dos can have a time, repeat, and be put in an order by hand; events can repeat.
# {real} is filled in per database, as in SCHEMA.
V4_COLUMNS = [("tasks", "due_time", "TEXT"), ("tasks", "repeat", "TEXT"), ("tasks", "sort", "{real}"),
              ("events", "repeat", "TEXT"), ("events", "repeat_until", "TEXT")]
YEARLY_SETTINGS = ("vision", "word", "revenue_target")   # stored per year as "vision:2027" etc.
UPGRADE_LOCK = 72702027   # any fixed number: two servers starting at once take turns upgrading


def _schema_version(db):
    """None for an empty database, otherwise the version of the tables in it."""
    if db.pg:
        found = db.q("SELECT to_regclass('meta') IS NOT NULL AS meta, to_regclass('settings') IS NOT NULL AS settings")[0]
    else:
        names = {r["name"] for r in db.q("SELECT name FROM sqlite_master WHERE type = 'table'")}
        found = {"meta": "meta" in names, "settings": "settings" in names}
    if found["meta"]:
        rows = db.q("SELECT value FROM meta WHERE key = 'schema_version'")
        if not rows:
            raise RuntimeError("the database has no schema version; refusing to guess")
        return int(rows[0]["value"])
    if found["settings"]:   # before accounts existed the version was kept among the settings
        rows = db.q("SELECT value FROM settings WHERE key = 'schema_version'")
        return int(rows[0]["value"]) if rows and str(rows[0]["value"]).isdigit() else 1
    return None


def _prepare(db):
    """Create the tables in an empty database; upgrade one made by an earlier version."""
    version = _schema_version(db)
    if version == SCHEMA_VERSION:
        return
    if db.pg:
        db.q("SELECT pg_advisory_xact_lock(?)", (UPGRADE_LOCK,))
        version = _schema_version(db)   # another server may have finished while we waited
        if version == SCHEMA_VERSION:
            return
    if version is not None and version > SCHEMA_VERSION:
        raise RuntimeError("this database was made by a newer version of the planner")
    if version == 3:
        # v4 only adds columns, so the rows stay where they are.
        real = "DOUBLE PRECISION" if db.pg else "REAL"
        for table, column, kind in V4_COLUMNS:
            db.q("ALTER TABLE %s ADD COLUMN %s %s" % (table, column, kind.format(real=real)))
        db.q("UPDATE meta SET value = ? WHERE key = 'schema_version'", (str(SCHEMA_VERSION),))
        return
    old = None
    if version is not None:
        # v3: accounts. Tables from before had no owner, and "one row per day" rules that would
        # clash between users. Read everything, rebuild the tables, and put every row back, with
        # its id unchanged, under one account: the owner's.
        if not db.pg:
            _safety_copy()
        old = {t: db.q("SELECT * FROM %s ORDER BY id" % t) for t in TABLE_ORDER}
        for t in reversed(TABLE_ORDER):
            db.q("DROP TABLE %s" % t)
    db.script(schema_sql(db.pg))
    db.q("INSERT INTO meta(key, value) VALUES ('schema_version', ?)", (str(SCHEMA_VERSION),))
    if old is not None:
        uid = db.q("INSERT INTO users(email) VALUES (?) RETURNING id", (OWNER_EMAIL or None,))[0]["id"]
        _put_rows(db, uid, _modernise(old), keep_ids=True)


def _safety_copy():
    """Before an upgrade rebuilds a SQLite database, keep a copy of it next to the original."""
    copy = SQLITE_PATH.with_name(SQLITE_PATH.stem + "-before-accounts.db")
    if copy.exists():
        return
    src, dst = sqlite3.connect(str(SQLITE_PATH)), sqlite3.connect(str(copy))
    try:
        src.backup(dst)
    finally:
        src.close()
        dst.close()


def _int(v):
    return int(v) if str(v).isdigit() else 0


def _modernise(data):
    """Rows from a backup file or an older database, in today's shape: {table: [row, ...]}."""
    out = {t: [dict(r) for r in (data.get(t) or []) if isinstance(r, dict)] for t in TABLE_ORDER}
    settings = {r.get("key"): r.get("value") for r in out["settings"]}
    meta = data.get("_meta") if isinstance(data.get("_meta"), dict) else {}
    version = max(_int(meta.get("version")), _int(settings.get("schema_version"))) or 1
    if version < 2:
        # v2: the planner is no longer tied to one year. Goals carry a year, and the vision,
        # word of the year and revenue target are kept separately for each year.
        legacy = _int(settings.get("year")) or 2027
        for g in out["goals"]:
            if g.get("year") is None:
                g["year"] = legacy
        yearly = {k: "%s:%d" % (k, legacy) for k in YEARLY_SETTINGS}
        kept = []
        for r in out["settings"]:
            new = yearly.get(r.get("key"))
            if new and new in settings:
                continue   # the per-year value is already there
            if new:
                r["key"] = new
            kept.append(r)
        out["settings"] = kept
    out["settings"] = [r for r in out["settings"] if r.get("key") != "schema_version"]
    return out


def _put_rows(db, uid, data, keep_ids=False):
    """Insert whole tables of rows for one user.

    keep_ids=True (upgrading a database in place) stores each row under the id it already had.
    Otherwise (restoring a backup file) every row gets a new id, because the ids in the file may
    already be in use by someone else, and rows that point at other rows are re-pointed to match.
    """
    now = time.strftime("%Y-%m-%d %H:%M:%S", time.gmtime())
    new_id = {}   # table -> {id in the file: id in the database}
    for t in TABLE_ORDER:
        rows = []
        for r in data.get(t) or []:
            ok = True
            for fk, parent, required in REFS.get(t, ()):
                if r.get(fk) is not None:
                    r[fk] = new_id.get(parent, {}).get(r[fk])   # None when the row it pointed at is not in the file
                ok = ok and (r.get(fk) is not None or not required)
            if ok:
                rows.append(r)
        cols = TABLES[t]["cols"]
        values = [[uid, r.get("created_at") or now] + [r.get(c) for c in cols] for r in rows]
        names = ["user_id", "created_at"] + cols
        ids = None
        if keep_ids:
            ids = [r["id"] for r in rows]
        elif t in PARENTS and rows:
            if db.pg:   # reserve a block of ids, so the rows can go in as one batch
                ids = [x["id"] for x in db.q("SELECT nextval(pg_get_serial_sequence('%s', 'id')) AS id FROM generate_series(1, ?)" % t, (len(rows),))]
            else:
                sql = "INSERT INTO %s (%s) VALUES (%s) RETURNING id" % (t, ",".join(names), ",".join("?" * len(names)))
                new_id[t] = {r.get("id"): db.q(sql, v)[0]["id"] for r, v in zip(rows, values)}
                continue
        if ids is not None:
            names, values = ["id"] + names, [[i] + v for i, v in zip(ids, values)]
            new_id[t] = {r.get("id"): i for r, i in zip(rows, ids)}
        db.many("INSERT INTO %s (%s) VALUES (%s)" % (t, ",".join(names), ",".join("?" * len(names))), values)
        if keep_ids and db.pg:   # continue numbering after the ids just stored
            db.q("SELECT setval(pg_get_serial_sequence('%s', 'id'), COALESCE((SELECT MAX(id) FROM %s), 0) + 1, false)" % (t, t))


def seed(db, uid, name=""):
    """Light starter content for a new account, dated around the year being planned."""
    today = datetime.date.today()
    year = today.year + (1 if today.month == 12 else 0)   # in December you are planning next year
    day = lambda n: (today + datetime.timedelta(days=n)).isoformat()   # noqa: E731
    mine = lambda rows: [(uid,) + tuple(r) for r in rows]   # noqa: E731
    db.many("INSERT INTO settings(user_id, key, value) VALUES (?, ?, ?)", mine([
        ("year", str(year)), ("name", name or ""), ("theme", "auto"),
        ("vision:%d" % year, "Build a calm, healthy, profitable year: grow the consulting practice, get fit, and keep time for the people who matter."),
        ("word:%d" % year, "Momentum"), ("revenue_target:%d" % year, "2400000"),
    ]))
    goals = [
        ("Grow consulting revenue to ₹24L", "Business", "Recurring retainers over one-off projects.", 1, [
            (1, "Sign new retainer clients", 3, 0, "clients"),
            (1, "Publish LinkedIn posts", 12, 0, "posts"),
            (2, "Revenue collected this quarter", 600000, 0, "₹"),
        ]),
        ("Run a 10K under 60 minutes", "Health", "Energy for everything else.", 2, [
            (1, "Run 3× a week", 36, 0, "runs"),
            (2, "Complete a 10K race", 1, 0, "race"),
        ]),
        ("Read 24 books", "Learning", "Learn from people who have done it.", 3, [(1, "Books finished", 6, 0, "books")]),
        ("Build a ₹5L emergency fund", "Finance", "Six months of runway, peace of mind.", 4, [(1, "Saved into emergency fund", 125000, 0, "₹")]),
    ]
    for title, area, why, sort, krs in goals:
        gid = db.q("INSERT INTO goals(user_id, title, area, why, sort, year) VALUES (?,?,?,?,?,?) RETURNING id", (uid, title, area, why, sort, year))[0]["id"]
        db.many("INSERT INTO key_results(user_id, goal_id, quarter, title, target, current, unit) VALUES (?,?,?,?,?,?,?)", [(uid, gid) + kr for kr in krs])
    db.many("INSERT INTO habits(user_id, name, area, target_per_week, sort) VALUES (?,?,?,?,?)", mine([
        ("Workout / run", "Health", 4, 1), ("Read 20 minutes", "Learning", 7, 2),
        ("Meditate 10 minutes", "Personal", 7, 3), ("Deep work block (2h)", "Business", 5, 4)]))
    db.many("INSERT INTO budgets(user_id, category, type, monthly_amount) VALUES (?,?,?,?)", mine([
        ("Consulting", "income", 200000), ("Other income", "income", 0),
        ("Rent", "expense", 35000), ("Groceries", "expense", 12000), ("Dining out", "expense", 6000),
        ("Transport", "expense", 5000), ("Utilities & bills", "expense", 4000), ("Subscriptions", "expense", 2500),
        ("Health & fitness", "expense", 4000), ("Shopping", "expense", 6000), ("Travel", "expense", 10000),
        ("Business expenses", "expense", 8000), ("Investments / SIP", "expense", 30000), ("Misc", "expense", 3000)]))
    db.many("INSERT INTO savings_goals(user_id, name, target, saved, deadline) VALUES (?,?,?,?,?)",
            mine([("Emergency fund", 500000, 0, "%d-12-31" % year), ("Travel fund", 150000, 0, "%d-10-01" % year)]))
    db.q("INSERT INTO clients(user_id, name, company, stage, value, next_step, next_date) VALUES (?,?,?,?,?,?,?)",
         (uid, "Example client (edit me)", "Example Co.", "lead", 150000, "Intro call", day(14)))
    db.many("INSERT INTO tasks(user_id, title, due_date, priority, area, repeat) VALUES (?,?,?,?,?,?)", mine([
        ("Write down %d goals and key results" % year, day(7), 1, "Personal", None),
        ("Set up this month's budget", day(8), 2, "Finance", "monthly"),
        ("Plan client outreach list", day(11), 1, "Business", None),
        ("Weekly review", day(10), 2, "Personal", "weekly"),
        ("Book annual health check-up", None, 3, "Health", None)]))
    db.many("INSERT INTO events(user_id, title, date, start_time, area) VALUES (?,?,?,?,?)", mine([
        ("New Year's Day", "%d-01-01" % year, None, "Personal"), ("Republic Day", "%d-01-26" % year, None, "Personal"),
        ("Independence Day", "%d-08-15" % year, None, "Personal"), ("Gandhi Jayanti", "%d-10-02" % year, None, "Personal"),
        ("Planning session", day(9), "10:00", "Business")]))


# --------------------------------------------------------------------------- accounts
def _owner_id(db):
    """The account that the password, or a copy with no login at all, opens: the planner from before accounts."""
    rows = db.q("SELECT id FROM users WHERE email = ?", (OWNER_EMAIL,)) if OWNER_EMAIL else []
    if not rows:
        rows = db.q("SELECT id FROM users WHERE email IS NULL ORDER BY id LIMIT 1")
    if rows:
        return rows[0]["id"]
    uid = db.q("INSERT INTO users(email) VALUES (?) RETURNING id", (OWNER_EMAIL or None,))[0]["id"]
    seed(db, uid)
    return uid


class SignInRefused(Exception):
    """Carries the reason shown on the sign-in screen (see PROBLEMS in frontend/src/ui/login.tsx)."""


def _google_user(db, sub, email, name):
    """The account for a Google sign-in, made on the first visit. Raises SignInRefused if it cannot be matched safely."""
    now = time.strftime("%Y-%m-%d %H:%M:%S", time.gmtime())
    rows = db.q("SELECT id, email, google_sub FROM users WHERE google_sub = ?", (sub,))
    if rows and rows[0]["email"] != email and db.q("SELECT 1 AS taken FROM users WHERE email = ?", (email,)):
        email = rows[0]["email"]   # their address changed to one another account uses; keep the one on file
    if not rows:
        rows = db.q("SELECT id, email, google_sub FROM users WHERE email = ?", (email,))
        if rows and rows[0]["google_sub"]:
            raise SignInRefused("mismatch")   # this address is tied to a different Google account
        if not rows and OWNER_EMAIL and email == OWNER_EMAIL:
            # The owner's first Google sign-in takes over the planner from before accounts.
            rows = db.q("SELECT id, email, google_sub FROM users WHERE email IS NULL ORDER BY id LIMIT 1")
    if rows:
        db.q("UPDATE users SET google_sub = ?, email = ?, name = ?, last_login = ? WHERE id = ?", (sub, email, name, now, rows[0]["id"]))
        return rows[0]["id"]
    if not OWNER_EMAIL and db.q("SELECT 1 AS waiting FROM users WHERE email IS NULL LIMIT 1"):
        # A planner from before accounts is waiting for its owner, and nobody has said who that is.
        # Handing out new planners now would leave the owner looking at an empty one.
        raise SignInRefused("setup")
    uid = db.q("INSERT INTO users(email, google_sub, name, last_login) VALUES (?,?,?,?) RETURNING id", (email, sub, name, now))[0]["id"]
    seed(db, uid, (name or "").split(" ")[0])
    return uid


# --------------------------------------------------------------------------- login
def auth_enabled():
    return bool(PASSWORD) or GOOGLE


def _ways():
    """Which sign-in methods this copy offers; sent to the login screen."""
    return {"google": GOOGLE, "password": bool(PASSWORD)}


def _signing_key():
    return hmac.new((SESSION_SECRET or PASSWORD or GOOGLE_CLIENT_SECRET).encode(), b"planner-session-v2", hashlib.sha256).digest()


def make_token(uid):
    """A signed "user.expiry" pair. Only this server can make one, so the cookie proves who is asking."""
    msg = "%d.%d" % (uid, int(time.time()) + SESSION_DAYS * 86400)
    return msg + "." + hmac.new(_signing_key(), msg.encode(), hashlib.sha256).hexdigest()


def token_user(token):
    """The user id inside a session cookie, or None if it is missing, forged or expired."""
    try:
        uid, exp, sig = token.split(".")
        good = hmac.new(_signing_key(), ("%s.%s" % (uid, exp)).encode(), hashlib.sha256).hexdigest()
        if hmac.compare_digest(sig.encode(), good.encode()) and int(exp) > time.time():
            return int(uid)
    except (ValueError, AttributeError):
        pass
    return None


def _cookie(headers, name):
    for part in (headers.get("Cookie") or "").split(";"):
        k, _, v = part.strip().partition("=")
        if k == name:
            return v
    return ""


def _is_https(headers):
    return ON_VERCEL or (headers.get("X-Forwarded-Proto") or "").split(",")[0].strip() == "https"


def _set_cookie(headers, name, value, max_age):
    c = "%s=%s; Path=/; HttpOnly; SameSite=Lax; Max-Age=%d" % (name, value, max_age)
    return ("Set-Cookie", c + ("; Secure" if _is_https(headers) else ""))


def _session_cookie(headers, uid):
    return _set_cookie(headers, SESSION_COOKIE, make_token(uid) if uid else "", SESSION_DAYS * 86400 if uid else 0)


def _client_ip(headers):
    return (headers.get("X-Real-Ip") or (headers.get("X-Forwarded-For") or "").split(",")[0] or "local").strip()[:64]


def _host(headers):
    return (headers.get("X-Forwarded-Host") or headers.get("Host") or "").split(",")[0].strip()


def _same_origin(headers):
    """Refuse writes sent by other websites open in the same browser."""
    origin = headers.get("Origin")
    return not origin or urlparse(origin).netloc == _host(headers)


# --------------------------------------------------------------------------- Google sign-in
# The standard "authorization code" flow, done by the server:
#   1. /api/auth/google/start     sends the browser to Google, remembering a one-time code in a cookie
#   2. Google asks the person to choose an account, then sends the browser back to
#      /api/auth/google/callback?code=...&state=...
#   3. the server swaps that code (plus the client secret) for the person's verified email address,
#      finds or creates their account, and sets the same session cookie a password login would.
def _redirect(location, cookies=()):
    return 302, [("Location", location), ("Cache-Control", "no-store")] + list(cookies), b""


def _google_redirect_uri(headers):
    return ("https" if _is_https(headers) else "http") + "://" + _host(headers) + GOOGLE_CALLBACK


def _google_start(headers):
    state, nonce = secrets.token_urlsafe(24), secrets.token_urlsafe(24)
    url = GOOGLE_AUTH_URL + "?" + urlencode({
        "client_id": GOOGLE_CLIENT_ID, "redirect_uri": _google_redirect_uri(headers), "response_type": "code",
        "scope": "openid email profile", "state": state, "nonce": nonce, "prompt": "select_account"})
    return _redirect(url, [_set_cookie(headers, OAUTH_COOKIE, state + "." + nonce, 600)])


def _google_claims(code, redirect_uri):
    """Swap the one-time code for what Google knows about the person who just signed in."""
    form = urlencode({"code": code, "client_id": GOOGLE_CLIENT_ID, "client_secret": GOOGLE_CLIENT_SECRET,
                      "redirect_uri": redirect_uri, "grant_type": "authorization_code"}).encode()
    req = urllib.request.Request(GOOGLE_TOKEN_URL, data=form, headers={"Content-Type": "application/x-www-form-urlencoded"})
    with urllib.request.urlopen(req, timeout=10) as r:
        id_token = json.loads(r.read().decode("utf-8"))["id_token"]
    # The token arrives straight from Google over HTTPS, in answer to a request that carried our
    # client secret, so it is trusted without checking its signature (Google's documented rule
    # for this flow). Its contents are still checked by the caller.
    payload = id_token.split(".")[1]
    return json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4)))


def _google_callback(headers, query):
    """Always answers with a redirect back to the planner; `?signin=reason` when it did not work."""
    done = [_set_cookie(headers, OAUTH_COOKIE, "", 0)]
    fail = lambda why: _redirect("/?signin=" + why, done)   # noqa: E731
    first = lambda k: (query.get(k) or [""])[0]   # noqa: E731
    state, _, nonce = _cookie(headers, OAUTH_COOKIE).partition(".")
    if first("error"):
        return fail("cancelled")
    if not state or not hmac.compare_digest(state.encode(), first("state").encode()):
        return fail("expired")   # not the browser that started, or it took more than ten minutes
    if not first("code"):
        return fail("failed")
    try:
        claims = _google_claims(first("code"), _google_redirect_uri(headers))
    except Exception as e:
        print("planner: Google sign-in failed: %s: %s" % (type(e).__name__, e), file=sys.stderr)
        return fail("failed")
    if (claims.get("aud") != GOOGLE_CLIENT_ID or claims.get("iss") not in ("https://accounts.google.com", "accounts.google.com")
            or claims.get("nonce") != nonce or _int(claims.get("exp")) < time.time()):
        return fail("failed")
    sub, email = str(claims.get("sub") or ""), str(claims.get("email") or "").strip().lower()
    if not sub or not email or claims.get("email_verified") not in (True, "true"):
        return fail("unverified")
    if ALLOWED_EMAILS and email not in ALLOWED_EMAILS and email != OWNER_EMAIL:
        return fail("not_allowed")
    for attempt in (1, 2):   # the code above cannot be used twice, so a dropped connection is retried here
        try:
            with open_db() as db, db.tx():
                uid = _google_user(db, sub, email, str(claims.get("name") or "")[:200])
            break
        except SignInRefused as e:
            return fail(str(e))
        except Exception as e:
            _drop_pg()
            if attempt == 2 or not _is_lost_connection(e):
                print("planner: Google sign-in could not be saved: %s: %s" % (type(e).__name__, e), file=sys.stderr)
                return fail("failed")
    return _redirect("/", done + [_session_cookie(headers, uid)])


# --------------------------------------------------------------------------- request handling
class HttpError(Exception):
    def __init__(self, status, message, **extra):
        super().__init__(message)
        self.status, self.message, self.extra = status, message, extra


def _json(obj, status=200, extra=()):
    body = json.dumps(obj, ensure_ascii=False, default=str).encode("utf-8")
    return status, [("Content-Type", "application/json; charset=utf-8"), ("Cache-Control", "no-store")] + list(extra), body


def _parts(raw_path):
    u = urlparse(raw_path)
    parts = [p for p in u.path.split("/") if p]
    if parts[:1] == ["api"]:
        parts = parts[1:]
    if parts in ([], ["index"], ["index.py"]):   # reached through the Vercel rewrite
        hinted = parse_qs(u.query).get("__path")
        if hinted:
            parts = [p for p in hinted[0].split("/") if p]
    return parts


def _is_data_error(e):
    if isinstance(e, sqlite3.IntegrityError):
        return True
    if USE_PG:
        import psycopg
        return isinstance(e, (psycopg.IntegrityError, psycopg.DataError))
    return False


def _is_lost_connection(e):
    if not USE_PG:
        return False
    import psycopg
    return isinstance(e, (psycopg.OperationalError, psycopg.InterfaceError))


def handle(method, raw_path, headers, body=b""):
    """Returns (status, [(header, value), ...], body_bytes). Never raises."""
    for attempt in (1, 2):
        try:
            return _handle(method.upper(), _parts(raw_path), headers, body or b"", parse_qs(urlparse(raw_path).query))
        except HttpError as e:
            return _json(dict(e.extra, error=e.message), e.status)
        except (ValueError, KeyError, TypeError) as e:
            return _json({"error": "Invalid request: %s" % e}, 400)
        except Exception as e:   # database and unexpected errors
            if _is_data_error(e):
                return _json({"error": "That could not be saved: %s" % str(e).splitlines()[0]}, 400)
            print("planner error: %s: %s" % (type(e).__name__, e), file=sys.stderr)
            if USE_PG:
                _drop_pg()
            # A hosted database drops idle connections; reconnect and try once more.
            if attempt == 1 and _is_lost_connection(e):
                continue
            return _json({"error": "The planner hit a server error. Please try again."}, 500)


def _handle(method, parts, headers, body, query):
    if ON_VERCEL and not auth_enabled():
        raise HttpError(503, "Setup needed: add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET (Google sign-in) or PLANNER_PASSWORD "
                             "as environment variables in your Vercel project settings, then redeploy.")
    if ON_VERCEL and not USE_PG:
        raise HttpError(503, "Setup needed: connect a Postgres database (Neon) to this Vercel project, then redeploy.")
    if len(body) > MAX_BODY:
        raise HttpError(413, "That file is too large.")
    if method != "GET" and not _same_origin(headers):
        raise HttpError(403, "Cross-site request refused.")

    if GOOGLE and method == "GET" and parts == ["auth", "google", "start"]:
        return _google_start(headers)
    if GOOGLE and method == "GET" and parts == ["auth", "google", "callback"]:
        return _google_callback(headers, query)

    # Who is asking. With no login configured (your own computer) it is always the owner.
    uid = token_user(_cookie(headers, SESSION_COOKIE)) if auth_enabled() else None
    authed = uid is not None or not auth_enabled()

    if parts == ["session"] and method == "GET":
        return _json(dict(_ways(), auth=auth_enabled(), authenticated=authed))
    if parts == ["logout"] and method == "POST":
        return _json({"ok": True}, extra=[_session_cookie(headers, None)])
    if parts == ["login"] and method == "POST":
        return _login(headers, _body_json(body))
    if not authed:
        raise HttpError(401, "Please log in.", **_ways())

    with open_db() as db:
        if uid is None:
            uid = _owner_id(db)
        return _dispatch(db, uid, method, parts, body, headers)


def _body_json(body):
    data = json.loads(body.decode("utf-8") or "{}") if body else {}
    if not isinstance(data, dict):
        raise ValueError("expected a JSON object")
    return data


def _login(headers, data):
    """Password login. It opens the owner's planner."""
    if not PASSWORD:
        if auth_enabled():
            raise HttpError(400, "This planner uses Google sign-in.")
        return _json({"ok": True})
    ip, now = _client_ip(headers), time.time()
    with open_db() as db:
        db.q("DELETE FROM login_attempts WHERE at < ?", (now - 86400,))
        since = now - LOGIN_WINDOW
        mine = db.q("SELECT COUNT(*) AS n FROM login_attempts WHERE ip = ? AND at > ?", (ip, since))[0]["n"]
        total = db.q("SELECT COUNT(*) AS n FROM login_attempts WHERE at > ?", (since,))[0]["n"]
        if mine >= LOGIN_MAX_PER_IP or total >= LOGIN_MAX_TOTAL:
            raise HttpError(429, "Too many wrong passwords. Wait 15 minutes and try again.")
        ok = hmac.compare_digest(str(data.get("password") or "").encode(), PASSWORD.encode())
        if ok:
            uid = _owner_id(db)
        else:
            db.q("INSERT INTO login_attempts(ip, at) VALUES (?, ?)", (ip, now))
    if not ok:
        time.sleep(0.4)
        raise HttpError(401, "Wrong password.")
    return _json({"ok": True}, extra=[_session_cookie(headers, uid)])


def _clean(table, body):
    data = {k: v for k, v in body.items() if k in TABLES[table]["cols"]}
    for k, v in data.items():
        if v == "":
            data[k] = None
        elif isinstance(v, bool):
            data[k] = int(v)
        elif isinstance(v, (dict, list)):
            raise ValueError("field %s must be a simple value" % k)
    return data


def _check_refs(db, uid, table, data):
    """A row may only point at rows of the same user (a key result at your own goal, and so on)."""
    for fk, parent, _ in REFS.get(table, ()):
        if data.get(fk) is not None and not db.q("SELECT 1 AS ok FROM %s WHERE id = ? AND user_id = ?" % parent, (data[fk], uid)):
            raise HttpError(400, "That could not be saved: it belongs to something that no longer exists.")


def _all(db, uid):
    """Everything one user owns, plus who they are (None if the account no longer exists)."""
    if db.pg:   # a single round trip to the database
        cols = ["(SELECT COALESCE(json_agg(t ORDER BY t.id), '[]'::json) FROM (SELECT %s FROM %s WHERE user_id = ?) t) AS %s" % (OUT[t], t, t) for t in TABLE_ORDER]
        cols.append("(SELECT json_build_object('email', email, 'name', name) FROM users WHERE id = ?) AS _me")
        data = dict(db.q("SELECT " + ", ".join(cols), [uid] * len(cols))[0])
    else:
        data = {t: db.q("SELECT %s FROM %s WHERE user_id = ? ORDER BY id" % (OUT[t], t), (uid,)) for t in TABLE_ORDER}
        me = db.q("SELECT email, name FROM users WHERE id = ?", (uid,))
        data["_me"] = me[0] if me else None
    if data["_me"] is None:
        raise HttpError(401, "Please log in.", **_ways())
    return data


def _dispatch(db, uid, method, parts, body, headers):
    if parts == ["all"] and method == "GET":
        data = _all(db, uid)
        data["_auth"] = auth_enabled()
        return _json(data)

    if parts == ["status"] and method == "GET":   # for the speed check in Settings
        trips = []
        for _ in range(3):
            start = time.perf_counter()
            db.q("SELECT 1 AS ok")
            trips.append((time.perf_counter() - start) * 1000)
        return _json({"app_region": os.environ.get("VERCEL_REGION") or "", "hosted": ON_VERCEL,
                      "database": "postgres" if db.pg else "sqlite", "db_region": _db_region(), "db_ms": round(min(trips), 1)})

    if parts == ["export"] and method == "GET":
        data = _all(db, uid)
        del data["_me"]
        data["_meta"] = {"app": "planner", "version": SCHEMA_VERSION}
        name = "planner-backup-%s.json" % datetime.date.today().isoformat()
        return _json(data, extra=[("Content-Disposition", 'attachment; filename="%s"' % name)])

    if parts == ["import"] and method == "POST":
        data = _body_json(body)
        if (data.get("_meta") or {}).get("app") not in ("planner", "planner-2027"):
            raise HttpError(400, "That is not a planner backup file.")
        rows = _modernise(data)   # backups made by an older version
        with db.tx():   # all or nothing: a backup that fails part-way leaves the existing data untouched
            for t in reversed(TABLE_ORDER):
                db.q("DELETE FROM %s WHERE user_id = ?" % t, (uid,))
            _put_rows(db, uid, rows)
        return _json({"ok": True})

    if parts == ["account"] and method == "DELETE":   # the account and everything in it
        db.q("DELETE FROM users WHERE id = ?", (uid,))   # every table's rows go with it (ON DELETE CASCADE)
        return _json({"ok": True}, extra=[_session_cookie(headers, None)])

    if not parts or parts[0] not in TABLES or len(parts) > 2:
        raise HttpError(404, "Not found.")
    table, spec = parts[0], TABLES[parts[0]]
    rid = parts[1] if len(parts) > 1 else None
    out = OUT[table]

    if method == "POST" and rid == "toggle" and table == "habit_logs":
        b = _body_json(body)
        key = (int(b["habit_id"]), str(b["date"]), uid)
        want = b.get("done")   # True / False sets that state; left out, it flips
        if want is not True:
            gone = db.q("DELETE FROM habit_logs WHERE habit_id=? AND date=? AND user_id=? RETURNING id", key)
            if gone or want is False:
                return _json({"done": False, "id": gone[0]["id"] if gone else None})
        # Reads the habit in the same statement, so a habit that is not yours adds nothing.
        rows = db.q("INSERT INTO habit_logs(user_id, habit_id, date) SELECT user_id, id, CAST(? AS TEXT) FROM habits WHERE id=? AND user_id=? "
                    "ON CONFLICT (habit_id, date) DO NOTHING RETURNING " + out, (key[1], key[0], uid))
        if not rows:
            rows = db.q("SELECT %s FROM habit_logs WHERE habit_id=? AND date=? AND user_id=?" % out, key)
        if not rows:
            raise HttpError(404, "Not found.")
        return _json({"done": True, "row": rows[0]})

    if rid is not None:
        if not rid.isdigit():
            raise HttpError(404, "Not found.")
        rid = int(rid)

    if method == "GET":
        if rid is None:
            return _json(db.q("SELECT %s FROM %s WHERE user_id=? ORDER BY id" % (out, table), (uid,)))
        rows = db.q("SELECT %s FROM %s WHERE id=? AND user_id=?" % (out, table), (rid, uid))
        if not rows:
            raise HttpError(404, "Not found.")
        return _json(rows[0])

    if method == "POST" and rid is None:
        b = _body_json(body)
        data = _clean(table, b)
        if not data:
            raise HttpError(400, "Nothing to save.")
        _check_refs(db, uid, table, data)
        cols = ["user_id"] + list(data)
        sql = "INSERT INTO %s (%s) VALUES (%s)" % (table, ",".join(cols), ",".join("?" * len(cols)))
        uniq = spec.get("unique")
        if b.get("_upsert") and uniq:
            upd = [c for c in data if c not in uniq]
            sql += " ON CONFLICT (%s) DO " % ",".join(uniq)
            sql += ("UPDATE SET " + ",".join("%s=excluded.%s" % (c, c) for c in upd)) if upd else "NOTHING"
        rows = db.q(sql + " RETURNING " + out, [uid] + list(data.values()))
        if not rows and uniq:   # ON CONFLICT DO NOTHING hit an existing row
            match = [c for c in uniq if c != "user_id"]
            rows = db.q("SELECT %s FROM %s WHERE user_id=? AND %s" % (out, table, " AND ".join("%s=?" % c for c in match)), [uid] + [data.get(c) for c in match])
        return _json(rows[0], 201)

    if method in ("PUT", "PATCH") and rid is not None:
        data = _clean(table, _body_json(body))
        if data:
            _check_refs(db, uid, table, data)
            rows = db.q("UPDATE %s SET %s WHERE id=? AND user_id=? RETURNING %s" % (table, ",".join("%s=?" % c for c in data), out), list(data.values()) + [rid, uid])
        else:
            rows = db.q("SELECT %s FROM %s WHERE id=? AND user_id=?" % (out, table), (rid, uid))
        if not rows:
            raise HttpError(404, "Not found.")
        return _json(rows[0])

    if method == "DELETE" and rid is not None:
        db.q("DELETE FROM %s WHERE id=? AND user_id=?" % table, (rid, uid))
        return _json({"ok": True})

    raise HttpError(405, "Method not allowed.")


def _db_region():
    """The cloud region in a hosted database address, e.g. ap-southeast-1. Not a secret."""
    host = urlparse(DATABASE_URL).hostname or "" if USE_PG else ""
    m = re.search(r"\.([a-z]{2}-[a-z]+-\d)\.aws\.|\.([a-z]+[a-z0-9]*)\.azure\.", host)
    return (m.group(1) or m.group(2)) if m else ""


def describe():
    """One line for the local server's start-up message."""
    where = "Postgres (DATABASE_URL)" if USE_PG else "SQLite file %s" % SQLITE_PATH
    ways = [w for w, on in (("Google", GOOGLE), ("password", bool(PASSWORD))) if on]
    return "%s, sign-in: %s" % (where, " + ".join(ways) if ways else "off (everything belongs to the owner)")
