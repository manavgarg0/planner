# Planner

A personal and business planner for one person: to-dos, calendar, goals, habits, health, journal, money and clients in one place. It works for any year and rolls over by itself each January.

It runs two ways from the same code:

- **On your own computer.** Nothing to install; data is a single SQLite file.
- **Hosted on Vercel.** Reachable from your phone and laptop, behind a password, with data in Postgres (Neon).

## Run it on your computer

```sh
./start.sh          # or: python3 server.py
```

It opens http://127.0.0.1:2027 in your browser. On a Mac you can also double-click **Open Planner.command**.
Needs Python 3.9 or newer, which macOS already has. Stop it with Ctrl+C.

Your data is saved in `data/planner.db`. That folder is in `.gitignore` and must stay out of git.

## Put it online with Vercel

1. **Push this repo to GitHub.**
2. **Import it in Vercel.** Add New → Project → choose the repo. Leave the framework as "Other"; `vercel.json` sets the rest.
3. **Add a database.** In the project's Storage tab, create a Neon Postgres database and connect it to the project. This adds the `DATABASE_URL` setting for you. Pick a region close to you.
4. **Set your password.** In Settings → Environment Variables add `PLANNER_PASSWORD` with a long password (16 characters or more). The code is public, so this password is the only lock.
5. **Deploy**, or Redeploy if the first deploy ran before steps 3 and 4.
6. **Open the site and log in.** The tables are created on first use.

Until `PLANNER_PASSWORD` and the database are both set, the hosted site refuses every request and tells you which step is missing.

Optional:

- `SESSION_SECRET`: a long random string for signing login cookies. If left out, one is derived from the password.
- Set the project's Function Region (Settings → Functions) to the same area as the database. It makes every click faster.

### Move your data from your computer to the hosted site

1. On your computer: Settings → **Download backup**.
2. On the hosted site: Settings → **Restore from file**, and choose that file.

Restoring replaces everything on the site you restore into. A backup that can't be read is rejected and nothing changes.

### Security

- One password; a login lasts 30 days on each device. Changing the password logs every device out.
- After 8 wrong passwords from one address, logins from it are refused for 15 minutes.
- Secrets live only in Vercel's settings. `.env.example` lists the names; never commit real values.

## Getting around quickly

| Do this | How |
|---|---|
| Search everything, jump to a page, run any action | `⌘K` or `/` |
| Add to-dos one after another | `N`, type, Enter |
| Quick add understands plain words | `Call Priya tomorrow ! #business`, `Pay rent 5 jan`, `Book flights next week` |
| New event | `E` |
| Go to a page | `1` to `9` |
| Previous / next (calendar, journal, months) | `←` `→` |
| Save an open form | `⌘↵` |
| Undo a delete or a move | `⌘Z`, or the Undo button in the message that appears |
| All shortcuts | `?` |

Drag to-dos and events to another day in the calendar, and drag clients between pipeline stages.
Text fields save by themselves as you type.

## What's inside

| Section | What it does |
|---|---|
| **Today** | Progress rings, today's and overdue to-dos, schedule, habit check-ins, health log, top 3 priorities, journal, money and client follow-ups |
| **Calendar** | Year, month and week views, weeks starting Monday. Click a day for its events, to-dos, habits and journal |
| **To-dos** | Quick add, due dates, priority, life areas, links to goals |
| **Goals** | A vision and word for each year, goals by life area, quarterly key results with progress |
| **Habits & Health** | Monthly habit grid with streaks; sleep, water, workouts, steps, weight, mood and energy with charts |
| **Journal** | Daily highlight, gratitude and notes |
| **Finance (₹)** | Transactions, monthly budgets against actual spending, income against expenses, savings goals |
| **Business** | Revenue against a yearly target, client pipeline, invoices. Marking an invoice paid records it as income |
| **Settings** | Name, planning year, revenue target, theme, backup and restore |

### Years

The arrows beside the year (in the sidebar and on the Goals page) switch the year you are planning. Goals, vision, word of the year and revenue target are kept separately for each year; everything else follows the calendar. When a new year starts the planner moves to it by itself, and in December it offers to start planning the next one. You can copy last year's goals forward in one click.

## How it's built

```
public/         the app in the browser: index.html, app.js, style.css (no build step, no dependencies)
backend/app.py  the whole backend: tables, login, and one handle() function
server.py       runs it on your computer (SQLite)
api/index.py    runs it on Vercel (Postgres)
vercel.json     sends /api/* to the function and sets security headers
```

The backend uses only Python's standard library, plus `psycopg` when it talks to Postgres.
