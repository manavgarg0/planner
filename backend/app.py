"""Planner backend.

One request handler, `handle()`, shared by:
  * backend/server.py  — local use on your own computer (SQLite file, no login needed)
  * api/index.py       — the hosted version on Vercel (Postgres, password login)

Which database is used depends on the environment:
  DATABASE_URL (or POSTGRES_URL) set  -> Postgres
  otherwise                           -> SQLite file at data/planner.db

Login is switched on by setting PLANNER_PASSWORD. On Vercel it is mandatory:
without it every request is refused, so a deployment is never left open by accident.
"""
import datetime
import hashlib
import hmac
import json
import os
import re
import sqlite3
import sys
import threading
import time
from contextlib import contextmanager
from pathlib import Path
from urllib.parse import parse_qs, urlparse

ROOT = Path(__file__).resolve().parent.parent
DATABASE_URL = os.environ.get("DATABASE_URL") or os.environ.get("POSTGRES_URL") or ""
SQLITE_PATH = Path(os.environ.get("PLANNER_DB") or ROOT / "data" / "planner.db")
PASSWORD = os.environ.get("PLANNER_PASSWORD") or ""
SESSION_SECRET = os.environ.get("SESSION_SECRET") or ""
ON_VERCEL = bool(os.environ.get("VERCEL"))
USE_PG = bool(DATABASE_URL)

SESSION_COOKIE = "planner_session"
SESSION_DAYS = 30
MAX_BODY = 6 * 1024 * 1024
LOGIN_WINDOW = 15 * 60          # seconds
LOGIN_MAX_PER_IP = 8            # wrong passwords allowed per address in the window
LOGIN_MAX_TOTAL = 60            # and across all addresses

# --------------------------------------------------------------------------- schema
# {pk} {ref} {real} {now} are filled in per database (see schema_sql).
SCHEMA = """
CREATE TABLE IF NOT EXISTS settings (
  id {pk},
  key TEXT NOT NULL UNIQUE,
  value TEXT,
  created_at TEXT DEFAULT {now}
);
CREATE TABLE IF NOT EXISTS goals (
  id {pk},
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
  title TEXT NOT NULL,
  notes TEXT,
  due_date TEXT,
  priority INTEGER DEFAULT 2,
  status TEXT DEFAULT 'todo',
  area TEXT DEFAULT 'Personal',
  goal_id {ref} REFERENCES goals(id) ON DELETE SET NULL,
  done_at TEXT,
  created_at TEXT DEFAULT {now}
);
CREATE TABLE IF NOT EXISTS events (
  id {pk},
  title TEXT NOT NULL,
  date TEXT NOT NULL,
  start_time TEXT,
  end_time TEXT,
  area TEXT DEFAULT 'Personal',
  notes TEXT,
  created_at TEXT DEFAULT {now}
);
CREATE TABLE IF NOT EXISTS habits (
  id {pk},
  name TEXT NOT NULL,
  area TEXT DEFAULT 'Health',
  target_per_week INTEGER DEFAULT 7,
  archived INTEGER DEFAULT 0,
  sort INTEGER DEFAULT 0,
  created_at TEXT DEFAULT {now}
);
CREATE TABLE IF NOT EXISTS habit_logs (
  id {pk},
  habit_id {ref} NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  created_at TEXT DEFAULT {now},
  UNIQUE (habit_id, date)
);
CREATE TABLE IF NOT EXISTS health_logs (
  id {pk},
  date TEXT NOT NULL UNIQUE,
  sleep_hours {real},
  water {real},
  workout_min {real},
  steps {real},
  weight {real},
  mood {real},
  energy {real},
  notes TEXT,
  created_at TEXT DEFAULT {now}
);
CREATE TABLE IF NOT EXISTS journal (
  id {pk},
  date TEXT NOT NULL UNIQUE,
  top1 TEXT, top2 TEXT, top3 TEXT,
  highlight TEXT,
  gratitude TEXT,
  notes TEXT,
  created_at TEXT DEFAULT {now}
);
CREATE TABLE IF NOT EXISTS transactions (
  id {pk},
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
  category TEXT NOT NULL,
  type TEXT DEFAULT 'expense',
  monthly_amount {real} DEFAULT 0,
  created_at TEXT DEFAULT {now}
);
CREATE TABLE IF NOT EXISTS savings_goals (
  id {pk},
  name TEXT NOT NULL,
  target {real} DEFAULT 0,
  saved {real} DEFAULT 0,
  deadline TEXT,
  created_at TEXT DEFAULT {now}
);
CREATE TABLE IF NOT EXISTS clients (
  id {pk},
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
CREATE INDEX IF NOT EXISTS idx_tasks_due ON tasks(due_date);
CREATE INDEX IF NOT EXISTS idx_events_date ON events(date);
CREATE INDEX IF NOT EXISTS idx_tx_date ON transactions(date);
CREATE INDEX IF NOT EXISTS idx_habit_logs_date ON habit_logs(date);
"""


def schema_sql(pg):
    if pg:
        return SCHEMA.format(pk="BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY", ref="BIGINT", real="DOUBLE PRECISION",
                             now="to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD HH24:MI:SS')")
    return SCHEMA.format(pk="INTEGER PRIMARY KEY AUTOINCREMENT", ref="INTEGER", real="REAL", now="CURRENT_TIMESTAMP")


# Whitelist of writable columns per table. Every SQL identifier we build comes from here.
TABLES = {
    "settings": {"cols": ["key", "value"], "unique": ["key"]},
    "goals": {"cols": ["title", "area", "description", "why", "status", "sort", "year"]},
    "key_results": {"cols": ["goal_id", "quarter", "title", "target", "current", "unit"]},
    "tasks": {"cols": ["title", "notes", "due_date", "priority", "status", "area", "goal_id", "done_at"]},
    "events": {"cols": ["title", "date", "start_time", "end_time", "area", "notes"]},
    "habits": {"cols": ["name", "area", "target_per_week", "archived", "sort"]},
    "habit_logs": {"cols": ["habit_id", "date"], "unique": ["habit_id", "date"]},
    "health_logs": {
        "cols": ["date", "sleep_hours", "water", "workout_min", "steps", "weight", "mood", "energy", "notes"],
        "unique": ["date"],
    },
    "journal": {"cols": ["date", "top1", "top2", "top3", "highlight", "gratitude", "notes"], "unique": ["date"]},
    "transactions": {"cols": ["date", "type", "category", "amount", "description", "account"]},
    "budgets": {"cols": ["category", "type", "monthly_amount"]},
    "savings_goals": {"cols": ["name", "target", "saved", "deadline"]},
    "clients": {"cols": ["name", "company", "email", "phone", "stage", "value", "next_step", "next_date", "notes"]},
    "invoices": {"cols": ["client_id", "number", "amount", "issue_date", "due_date", "status", "paid_date"]},
}
TABLE_ORDER = list(TABLES)   # parents before children (matters for restore)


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
        self.conn.executescript(sql)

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
                    _prepare(first)
                    first.conn.commit()
                finally:
                    first.conn.close()
                _ready = True
        db = SqliteDB(SQLITE_PATH)
        try:
            with db.conn:
                yield db
        finally:
            db.conn.close()


SCHEMA_VERSION = 2
YEARLY_SETTINGS = ("vision", "word", "revenue_target")   # stored per year as "vision:2027" etc.


def _prepare(db):
    """Create tables if missing, add starter content to a brand-new database, upgrade an older one."""
    db.script(schema_sql(db.pg))
    settings = {r["key"]: r["value"] for r in db.q("SELECT key, value FROM settings")}
    if not settings:
        seed(db)
    else:
        _upgrade(db, settings)


def _upgrade(db, settings=None):
    """Bring data saved by an earlier version (or restored from an old backup) up to date."""
    if settings is None:
        settings = {r["key"]: r["value"] for r in db.q("SELECT key, value FROM settings")}
    if str(settings.get("schema_version") or "").isdigit() and int(settings["schema_version"]) >= SCHEMA_VERSION:
        return
    # v2: the planner is no longer tied to one year. Goals carry a year, and the
    # vision, word of the year and revenue target are kept separately for each year.
    if db.pg:
        db.q("ALTER TABLE goals ADD COLUMN IF NOT EXISTS year INTEGER")
    elif "year" not in [r["name"] for r in db.q("PRAGMA table_info(goals)")]:
        db.q("ALTER TABLE goals ADD COLUMN year INTEGER")
    legacy = settings.get("year") or ""
    legacy = int(legacy) if legacy.isdigit() else 2027
    db.q("UPDATE goals SET year = ? WHERE year IS NULL", (legacy,))
    for k in YEARLY_SETTINGS:
        if k in settings:
            if "%s:%d" % (k, legacy) in settings:
                db.q("DELETE FROM settings WHERE key = ?", (k,))
            else:
                db.q("UPDATE settings SET key = ? WHERE key = ?", ("%s:%d" % (k, legacy), k))
    db.q("INSERT INTO settings(key, value) VALUES ('schema_version', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value", (str(SCHEMA_VERSION),))


def seed(db):
    """Light starter content for a fresh database, dated around the year being planned."""
    today = datetime.date.today()
    year = today.year + (1 if today.month == 12 else 0)   # in December you are planning next year
    day = lambda n: (today + datetime.timedelta(days=n)).isoformat()   # noqa: E731
    db.many("INSERT INTO settings(key, value) VALUES (?, ?)", [
        ("schema_version", str(SCHEMA_VERSION)), ("year", str(year)), ("name", ""), ("theme", "auto"),
        ("vision:%d" % year, "Build a calm, healthy, profitable year: grow the consulting practice, get fit, and keep time for the people who matter."),
        ("word:%d" % year, "Momentum"), ("revenue_target:%d" % year, "2400000"),
    ])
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
        gid = db.q("INSERT INTO goals(title, area, why, sort, year) VALUES (?,?,?,?,?) RETURNING id", (title, area, why, sort, year))[0]["id"]
        db.many("INSERT INTO key_results(goal_id, quarter, title, target, current, unit) VALUES (?,?,?,?,?,?)", [(gid,) + kr for kr in krs])
    db.many("INSERT INTO habits(name, area, target_per_week, sort) VALUES (?,?,?,?)", [
        ("Workout / run", "Health", 4, 1), ("Read 20 minutes", "Learning", 7, 2),
        ("Meditate 10 minutes", "Personal", 7, 3), ("Deep work block (2h)", "Business", 5, 4)])
    db.many("INSERT INTO budgets(category, type, monthly_amount) VALUES (?,?,?)", [
        ("Consulting", "income", 200000), ("Other income", "income", 0),
        ("Rent", "expense", 35000), ("Groceries", "expense", 12000), ("Dining out", "expense", 6000),
        ("Transport", "expense", 5000), ("Utilities & bills", "expense", 4000), ("Subscriptions", "expense", 2500),
        ("Health & fitness", "expense", 4000), ("Shopping", "expense", 6000), ("Travel", "expense", 10000),
        ("Business expenses", "expense", 8000), ("Investments / SIP", "expense", 30000), ("Misc", "expense", 3000)])
    db.many("INSERT INTO savings_goals(name, target, saved, deadline) VALUES (?,?,?,?)",
            [("Emergency fund", 500000, 0, "%d-12-31" % year), ("Travel fund", 150000, 0, "%d-10-01" % year)])
    db.q("INSERT INTO clients(name, company, stage, value, next_step, next_date) VALUES (?,?,?,?,?,?)",
         ("Example client (edit me)", "Example Co.", "lead", 150000, "Intro call", day(14)))
    db.many("INSERT INTO tasks(title, due_date, priority, area) VALUES (?,?,?,?)", [
        ("Write down %d goals and key results" % year, day(7), 1, "Personal"),
        ("Set up this month's budget", day(8), 2, "Finance"),
        ("Plan client outreach list", day(11), 1, "Business"),
        ("Weekly review", day(10), 2, "Personal"),
        ("Book annual health check-up", None, 3, "Health")])
    db.many("INSERT INTO events(title, date, start_time, area) VALUES (?,?,?,?)", [
        ("New Year's Day", "%d-01-01" % year, None, "Personal"), ("Republic Day", "%d-01-26" % year, None, "Personal"),
        ("Independence Day", "%d-08-15" % year, None, "Personal"), ("Gandhi Jayanti", "%d-10-02" % year, None, "Personal"),
        ("Planning session", day(9), "10:00", "Business")])


# --------------------------------------------------------------------------- login
def auth_enabled():
    return bool(PASSWORD)


def _signing_key():
    return hmac.new((SESSION_SECRET or PASSWORD).encode(), b"planner-session-v1", hashlib.sha256).digest()


def make_token():
    exp = str(int(time.time()) + SESSION_DAYS * 86400)
    return exp + "." + hmac.new(_signing_key(), exp.encode(), hashlib.sha256).hexdigest()


def valid_token(token):
    try:
        exp, sig = token.split(".", 1)
        good = hmac.new(_signing_key(), exp.encode(), hashlib.sha256).hexdigest()
        return hmac.compare_digest(sig, good) and int(exp) > time.time()
    except (ValueError, AttributeError):
        return False


def _cookie(headers, name):
    for part in (headers.get("Cookie") or "").split(";"):
        k, _, v = part.strip().partition("=")
        if k == name:
            return v
    return ""


def _is_https(headers):
    return ON_VERCEL or (headers.get("X-Forwarded-Proto") or "").split(",")[0].strip() == "https"


def _session_cookie(headers, value, max_age):
    c = "%s=%s; Path=/; HttpOnly; SameSite=Lax; Max-Age=%d" % (SESSION_COOKIE, value, max_age)
    return c + ("; Secure" if _is_https(headers) else "")


def _client_ip(headers):
    return (headers.get("X-Real-Ip") or (headers.get("X-Forwarded-For") or "").split(",")[0] or "local").strip()[:64]


def _same_origin(headers):
    """Refuse writes sent by other websites open in the same browser."""
    origin = headers.get("Origin")
    if not origin:
        return True
    host = (headers.get("X-Forwarded-Host") or headers.get("Host") or "").split(",")[0].strip()
    return urlparse(origin).netloc == host


# --------------------------------------------------------------------------- request handling
class HttpError(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status, self.message = status, message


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
            return _handle(method.upper(), _parts(raw_path), headers, body or b"")
        except HttpError as e:
            return _json({"error": e.message}, e.status)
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


def _handle(method, parts, headers, body):
    if ON_VERCEL and not PASSWORD:
        raise HttpError(503, "Setup needed: add a PLANNER_PASSWORD environment variable in your Vercel project settings, then redeploy.")
    if ON_VERCEL and not USE_PG:
        raise HttpError(503, "Setup needed: connect a Postgres database (Neon) to this Vercel project, then redeploy.")
    if len(body) > MAX_BODY:
        raise HttpError(413, "That file is too large.")
    if method != "GET" and not _same_origin(headers):
        raise HttpError(403, "Cross-site request refused.")

    authed = (not auth_enabled()) or valid_token(_cookie(headers, SESSION_COOKIE))

    if parts == ["session"] and method == "GET":
        return _json({"auth": auth_enabled(), "authenticated": authed})
    if parts == ["logout"] and method == "POST":
        return _json({"ok": True}, extra=[("Set-Cookie", _session_cookie(headers, "", 0))])
    if parts == ["login"] and method == "POST":
        return _login(headers, _body_json(body))
    if not authed:
        raise HttpError(401, "Please log in.")

    with open_db() as db:
        return _dispatch(db, method, parts, body)


def _body_json(body):
    data = json.loads(body.decode("utf-8") or "{}") if body else {}
    if not isinstance(data, dict):
        raise ValueError("expected a JSON object")
    return data


def _login(headers, data):
    if not auth_enabled():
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
        if not ok:
            db.q("INSERT INTO login_attempts(ip, at) VALUES (?, ?)", (ip, now))
    if not ok:
        time.sleep(0.4)
        raise HttpError(401, "Wrong password.")
    return _json({"ok": True}, extra=[("Set-Cookie", _session_cookie(headers, make_token(), SESSION_DAYS * 86400))])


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


def _all(db):
    if db.pg:   # a single round trip to the database
        cols = ", ".join("(SELECT COALESCE(json_agg(t ORDER BY t.id), '[]'::json) FROM %s t) AS %s" % (t, t) for t in TABLE_ORDER)
        return dict(db.q("SELECT " + cols)[0])
    return {t: db.q("SELECT * FROM %s ORDER BY id" % t) for t in TABLE_ORDER}


def _dispatch(db, method, parts, body):
    if parts == ["all"] and method == "GET":
        data = _all(db)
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
        data = _all(db)
        data["_meta"] = {"app": "planner", "version": SCHEMA_VERSION}
        name = "planner-backup-%s.json" % datetime.date.today().isoformat()
        return _json(data, extra=[("Content-Disposition", 'attachment; filename="%s"' % name)])

    if parts == ["import"] and method == "POST":
        data = _body_json(body)
        if (data.get("_meta") or {}).get("app") not in ("planner", "planner-2027"):
            raise HttpError(400, "That is not a planner backup file.")
        with db.tx():   # all or nothing: a backup that fails part-way leaves the existing data untouched
            for t in reversed(TABLE_ORDER):
                db.q("DELETE FROM %s" % t)
            for t in TABLE_ORDER:
                cols = ["id", "created_at"] + TABLES[t]["cols"]
                sql = "INSERT INTO %s (%s) VALUES (%s)" % (t, ",".join(cols), ",".join("?" * len(cols)))
                db.many(sql, [[r.get(c) for c in cols] for r in data.get(t) or [] if isinstance(r, dict)])
                if db.pg:   # continue numbering after the restored ids
                    db.q("SELECT setval(pg_get_serial_sequence('%s', 'id'), COALESCE((SELECT MAX(id) FROM %s), 0) + 1, false)" % (t, t))
            _upgrade(db)   # backups made by an older version
        return _json({"ok": True})

    if not parts or parts[0] not in TABLES or len(parts) > 2:
        raise HttpError(404, "Not found.")
    table, spec = parts[0], TABLES[parts[0]]
    rid = parts[1] if len(parts) > 1 else None

    if method == "POST" and rid == "toggle" and table == "habit_logs":
        b = _body_json(body)
        key = (int(b["habit_id"]), str(b["date"]))
        want = b.get("done")   # True / False sets that state; left out, it flips
        if want is not True:
            gone = db.q("DELETE FROM habit_logs WHERE habit_id=? AND date=? RETURNING id", key)
            if gone or want is False:
                return _json({"done": False, "id": gone[0]["id"] if gone else None})
        rows = db.q("INSERT INTO habit_logs(habit_id, date) VALUES (?,?) ON CONFLICT (habit_id, date) DO NOTHING RETURNING *", key)
        if not rows:
            rows = db.q("SELECT * FROM habit_logs WHERE habit_id=? AND date=?", key)
        return _json({"done": True, "row": rows[0]})

    if rid is not None:
        if not rid.isdigit():
            raise HttpError(404, "Not found.")
        rid = int(rid)

    if method == "GET":
        if rid is None:
            return _json(db.q("SELECT * FROM %s ORDER BY id" % table))
        rows = db.q("SELECT * FROM %s WHERE id=?" % table, (rid,))
        if not rows:
            raise HttpError(404, "Not found.")
        return _json(rows[0])

    if method == "POST" and rid is None:
        b = _body_json(body)
        data = _clean(table, b)
        if not data:
            raise HttpError(400, "Nothing to save.")
        cols = list(data)
        sql = "INSERT INTO %s (%s) VALUES (%s)" % (table, ",".join(cols), ",".join("?" * len(cols)))
        uniq = spec.get("unique")
        if b.get("_upsert") and uniq:
            upd = [c for c in cols if c not in uniq]
            sql += " ON CONFLICT (%s) DO " % ",".join(uniq)
            sql += ("UPDATE SET " + ",".join("%s=excluded.%s" % (c, c) for c in upd)) if upd else "NOTHING"
        rows = db.q(sql + " RETURNING *", [data[c] for c in cols])
        if not rows and uniq:   # ON CONFLICT DO NOTHING hit an existing row
            rows = db.q("SELECT * FROM %s WHERE %s" % (table, " AND ".join("%s=?" % c for c in uniq)), [data.get(c) for c in uniq])
        return _json(rows[0], 201)

    if method in ("PUT", "PATCH") and rid is not None:
        data = _clean(table, _body_json(body))
        if data:
            rows = db.q("UPDATE %s SET %s WHERE id=? RETURNING *" % (table, ",".join("%s=?" % c for c in data)), list(data.values()) + [rid])
        else:
            rows = db.q("SELECT * FROM %s WHERE id=?" % table, (rid,))
        if not rows:
            raise HttpError(404, "Not found.")
        return _json(rows[0])

    if method == "DELETE" and rid is not None:
        db.q("DELETE FROM %s WHERE id=?" % table, (rid,))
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
    return "%s, login %s" % (where, "ON" if auth_enabled() else "off")
