# Planner

A personal and business planner for one person: to-dos, calendar, goals, habits, health, journal, money and clients in one place. It works for any year and rolls over by itself each January.

The project has two halves, each in its own folder:

| Folder | What it is | Language |
|---|---|---|
| [`frontend/`](frontend) | Everything you see and click | React and TypeScript, built with Vite |
| [`backend/`](backend) | Stores the data and checks the login | Python (standard library), with SQLite on your own computer or Postgres when hosted |

It runs two ways from the same code:

- **On your own computer.** Data is a single SQLite file; no login.
- **Hosted on Vercel.** Reachable from your phone and laptop, behind a password, with data in Postgres (Neon).

## Run it on your computer

You need Python 3.9+ (already on macOS) and [Node.js](https://nodejs.org) 22 or newer.

```sh
cd frontend
npm install        # once
npm run build      # once, and again after changing anything in frontend/src/
cd ..
python3 backend/server.py
```

It opens http://127.0.0.1:2027 in your browser. Stop it with Ctrl+C.
Your data is saved in `data/planner.db`. That folder is in `.gitignore` and must stay out of git.

### Working on the code

Run the two halves side by side:

```sh
python3 backend/server.py --no-browser    # the backend, on port 2027
cd frontend && npm run dev                # the app with live reload, on http://localhost:5173
```

`npm run dev` forwards `/api` to the Python server, so both need to be running.

Commands to run inside `frontend/`:

| Command | What it does |
|---|---|
| `npm run dev` | Development server with live reload |
| `npm run build` | Type-check, then build the app into `frontend/dist/` |
| `npm run typecheck` | Type-check only |
| `npm test` | Unit tests (dates, money formatting, the plain-words to-do parser) |

## Put it online with Vercel

1. **Push this repo to GitHub.**
2. **Import it in Vercel.** Add New → Project → choose the repo. Leave the settings as they are; `vercel.json` tells Vercel how to build `frontend/` and where the backend is.
3. **Add a database.** In the project's Storage tab, create a Neon Postgres database and connect it to the project. This adds the `DATABASE_URL` setting for you. Pick a region close to you.
4. **Set your password.** In Settings → Environment Variables add `PLANNER_PASSWORD` with a long password (16 characters or more). The code is public, so this password is the only lock.
5. **Deploy**, or Redeploy if the first deploy ran before steps 3 and 4.
6. **Open the site and log in.** The tables are created on first use.

Until `PLANNER_PASSWORD` and the database are both set, the hosted site refuses every request and tells you which step is missing.

Optional:

- `SESSION_SECRET`: a long random string for signing login cookies. If left out, one is derived from the password.
- Set the project's Function Region (Settings → Functions) to the same area as the database. **Settings → Speed** inside the planner shows whether they match and which region to pick.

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
Changes show on screen at once and save in the background; the sidebar says when everything is saved.

## What's inside

| Section | What it does |
|---|---|
| **Today** | Progress rings, today's and overdue to-dos, schedule, habit check-ins, health log, top 3 priorities, journal, money and client follow-ups |
| **Calendar** | Year, month and week views, weeks starting Monday. Open a day for its events, to-dos, habits and journal |
| **To-dos** | Quick add, due dates, priority, life areas, links to goals |
| **Goals** | A vision and word for each year, goals by life area, quarterly key results with progress |
| **Habits & Health** | Monthly habit grid with streaks; sleep, water, workouts, steps, weight, mood and energy with charts |
| **Journal** | Daily highlight, gratitude and notes |
| **Finance (₹)** | Transactions, monthly budgets against actual spending, income against expenses, savings goals |
| **Business** | Revenue against a yearly target, client pipeline, invoices. Marking an invoice paid records it as income |
| **Settings** | Appearance (style, menu position, light or dark, spacing), name, planning year, revenue target, speed check, backup and restore |

### Looks

Settings → Appearance changes how the planner looks without changing how it works. Choices apply at once and are saved with your data, so they follow you between devices.

| Choice | Options |
|---|---|
| **Style** | Classic (clean and quiet), Glass (frosted panels on colour), Bold (thick lines, loud colour), Neon (dark with a glow), Paper (warm, serif, editorial), Candy (round, soft and playful) |
| **Menu position** | Sidebar, Top bar, or a floating Dock. On a phone it is always a bar along the bottom |
| **Light or dark** | Match the system, Light, or Dark. Neon only comes in dark |
| **Spacing** | Comfortable or Compact (Compact applies with a mouse or trackpad) |

To try a look without saving it, add it to the address: `?style=glass&layout=dock&mode=dark`.

### Years

The arrows beside the year (in the sidebar and on the Goals page) switch the year you are planning. Goals, vision, word of the year and revenue target are kept separately for each year; everything else follows the calendar. When a new year starts the planner moves to it by itself, and in December it offers to start planning the next one. You can copy last year's goals forward in one click.

## How it's built

```
planner/
├── frontend/                 the app in the browser
│   ├── index.html
│   ├── package.json          dependencies and the npm commands
│   └── src/
│       ├── main.tsx, App.tsx     entry point; the shell: sidebar, keyboard shortcuts, page switching
│       ├── views/                one file per page (Today, Calendar, To-dos, …)
│       ├── ui/                   shared pieces: forms, pop-ups, search palette, charts, drag and drop
│       ├── forms.tsx             the new/edit form for each kind of thing
│       ├── dialogs.tsx           pop-ups that show live data (a day, the health log, budgets)
│       ├── lib/store.ts          all data and the rules for changing it (see below)
│       ├── lib/                  dates, money formatting, the plain-words parser, types, the list of looks
│       ├── styles.css            the Classic style, including the phone and tablet layouts
│       └── looks.css             the other styles, the menu positions and compact spacing
│
├── backend/                  the server
│   ├── app.py                the whole backend: tables, login, and one handle() function
│   └── server.py             runs it on your computer (serves frontend/dist/, uses SQLite)
│
├── api/index.py              Vercel's entry point: a few lines that pass requests to backend/app.py
├── vercel.json               how Vercel builds frontend/, routes /api, and the security headers
├── requirements.txt          the backend's one Python dependency (Postgres driver), for Vercel
└── data/                     your local database (never committed)
```

Three things sit at the top level because Vercel only looks for them there: `api/`, `vercel.json` and `requirements.txt`.

**How a click becomes saved data.** A page in `frontend/src/views/` calls a function in `frontend/src/lib/store.ts`. The store changes the data in memory and the screen redraws at once. It then sends the change to `/api/...` in the background, one request at a time and in order. On your computer `backend/server.py` receives it; on Vercel `api/index.py` does. Both hand it to `handle()` in `backend/app.py`, which checks the login and writes to the database. If a save fails, the planner says so and reloads what the server has.

A row can be edited, ticked or deleted before the server has even given it an id.
