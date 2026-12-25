# Planner

A personal and business planner: to-dos, calendar, goals, habits, health, journal, money and clients in one place. It works for any year and rolls over by itself each January. Hosted, people sign in with Google and each account gets its own private planner.

The project has two halves, each in its own folder:

| Folder | What it is | Language |
|---|---|---|
| [`frontend/`](frontend) | Everything you see and click | React and TypeScript, built with Vite |
| [`backend/`](backend) | Stores the data, signs people in, and keeps each account's data apart | Python (standard library), with SQLite on your own computer or Postgres when hosted |

It runs two ways from the same code:

- **On your own computer.** Data is a single SQLite file; no login.
- **Hosted on Vercel.** Reachable from your phone and laptop, with data in Postgres (Neon). People sign in with Google, and each Google account has its own planner. A single password can be used instead of, or as well as, Google.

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
| `npm test` | Unit tests (dates, repeats, money formatting, the plain-words to-do parser) |

## Put it online with Vercel

1. **Push this repo to GitHub.**
2. **Import it in Vercel.** Add New → Project → choose the repo. Leave the settings as they are; `vercel.json` tells Vercel how to build `frontend/` and where the backend is.
3. **Add a database.** In the project's Storage tab, create a Neon Postgres database and connect it to the project. This adds the `DATABASE_URL` setting for you. Pick a region close to you.
4. **Choose how people sign in** (next section) and add those settings under Settings → Environment Variables.
5. **Deploy**, or Redeploy if the first deploy ran before steps 3 and 4. Environment variables only take effect on a new deployment.
6. **Open the site and sign in.** The tables are created on first use, and a later version upgrades them by itself the first time it runs.

Until a sign-in method and the database are both set, the hosted site refuses every request and tells you which step is missing.

Optional: set the project's Function Region (Settings → Functions) to the same area as the database. **Settings → Speed** inside the planner shows whether they match and which region to pick.

### Sign-in

| Setting | What it does |
|---|---|
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Turns on **Continue with Google**. Every Google account that signs in gets its own planner |
| `OWNER_EMAIL` | The Google address that owns the planner already in the database (the one from before accounts, or the one the password opens) |
| `SESSION_SECRET` | A long random string that signs login cookies. Recommended. Changing it logs everyone out |
| `ALLOWED_EMAILS` | Optional guest list, separated by commas. If set, only these addresses and `OWNER_EMAIL` can sign in |
| `PLANNER_PASSWORD` | A password that opens the owner's planner. Use it alone for a one-person site, or alongside Google as a second way in |

To get the two Google values (free, no billing account needed):

1. At [console.cloud.google.com](https://console.cloud.google.com) create a project, then open **Google Auth Platform**.
2. **Branding:** give the app a name and your support email. **Audience:** choose External.
3. **Clients → Create client → Web application.** Under *Authorized redirect URIs* add your site's address followed by `/api/auth/google/callback`, for example `https://your-site.vercel.app/api/auth/google/callback`. It must match exactly. Add `http://127.0.0.1:2027/api/auth/google/callback` too if you want Google sign-in on your computer.
4. Copy the Client ID and Client secret into Vercel. The secret is shown only once.
5. **Audience → Publish app** when you are ready for other people. Until then only the test users you list can sign in.

Sign-in only works at the address you registered in step 3. Vercel's preview deployments have other addresses, so open the main one.

**Upgrading a site that used only a password.** Deploying this version keeps working with just `PLANNER_PASSWORD`. On first use the database is upgraded in one all-or-nothing step: every existing row is kept, with the same id, under one account, the owner's. Download a backup from Settings first anyway. Then add the Google settings and `OWNER_EMAIL`, redeploy, and sign in with that Google account to find your planner as you left it. Once that works you can delete `PLANNER_PASSWORD`.

While an existing planner has no owner address, Google sign-in is refused with a setup message, so nobody is handed an empty planner by mistake. If `OWNER_EMAIL` was mistyped and your Google account got a new starter planner instead of yours: correct the setting, redeploy, sign in, choose Settings → Account → **Delete account** (this removes only the starter planner), and sign in again.

### Move your data from your computer to the hosted site

1. On your computer: Settings → **Download backup**.
2. On the hosted site: Settings → **Restore from file**, and choose that file.

A backup holds one account's data, and restoring replaces everything in the account you are signed in to; other accounts are not touched. A backup that can't be read is rejected and nothing changes.

### Security

- Every row in the database carries its owner, and every request is limited to the signed-in account. One account cannot read, change, link to or delete another's data.
- Google sign-in asks only for your name and email address. The planner never sees a Google password and cannot read anything else in the account.
- A login lasts 30 days on each device. Settings → Account has **Log out** and, for Google accounts, **Delete account**, which removes the account and everything in it.
- After 8 wrong passwords from one address, password logins from it are refused for 15 minutes.
- Secrets live only in Vercel's settings. `.env.example` lists the names; never commit real values.
- Whoever runs the site can read its database. If you invite other people, tell them that.

## Getting around quickly

| Do this | How |
|---|---|
| Search everything, jump to a page, run any action | `⌘K` or `/` |
| Add to-dos one after another | `N`, type, Enter |
| Quick add understands plain words | `Call Priya tomorrow 5pm ! #business`, `Pay rent 5 jan every month`, `Book flights next week` |
| New event | `E` |
| Go to a page | `1` to `9` |
| Previous / next (calendar, journal, months) | `←` `→` |
| Save an open form | `⌘↵` |
| Undo a delete or a move | `⌘Z`, or the Undo button in the message that appears |
| All shortcuts | `?` |

Drag a to-do up or down to put a list in your own order. Drag to-dos and events to another day in the calendar, and clients between pipeline stages.
On a phone there is no dragging: the **+** button adds from any page, and the **⋯** on a to-do moves it to another day, up or down its list, or deletes it.
Changes show on screen at once and save in the background; the sidebar says when everything is saved.

## What's inside

| Section | What it does |
|---|---|
| **Today** | Overdue and today's to-dos first, then habit check-ins and the schedule. Journal and health log sit in a check-in card that stays folded until you open it. A "Needs attention" card appears only when an invoice is late, a client follow-up is due, or a budget is overspent |
| **Calendar** | Year, month and week views, weeks starting Monday. Events can repeat. Open a day for its events, to-dos, habits and journal |
| **To-dos** | Quick add, due dates and times, repeats (daily, weekdays, weekly, monthly, yearly), priority, life areas, links to goals, your own order |
| **Goals** | A vision and word for each year, goals by life area, quarterly key results with progress |
| **Habits & Health** | Two tabs. Habits: a monthly grid with streaks. Health: sleep, water, workouts, steps, weight, mood and energy, with charts and the days you logged |
| **Journal** | Daily highlight, gratitude and notes |
| **Finance (₹)** | Transactions first, then monthly budgets against actual spending, savings goals, and income against expenses by month |
| **Business** | Revenue for the calendar year against a target you set there, client pipeline (finished and lost clients folded away), invoices. Marking an invoice paid records it as income |
| **Settings** | Name and account, backup and restore, appearance (style, menu position, light or dark, spacing), speed check |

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

The arrows beside the year on the Goals page switch the year you are planning. Goals, vision and word of the year are kept separately for each year. When a new year starts the planner moves to it by itself, and in December it offers to start planning the next one. You can copy last year's goals forward in one click.

Business has its own year arrows and opens on the current calendar year, so in December you still see this year's revenue while Goals is already on next year. Everything else follows the calendar.

### Repeats

A to-do that repeats stays one to-do: tick it off and the next one is added for its next date (a late one skips ahead to the next date still to come); un-tick it and that next one is taken away again. An event that repeats shows on every day it falls on, optionally until an end date, and is changed or deleted as a whole.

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
│   ├── app.py                the whole backend: tables, accounts, sign-in, and one handle() function
│   └── server.py             runs it on your computer (serves frontend/dist/, uses SQLite)
│
├── api/index.py              Vercel's entry point: a few lines that pass requests to backend/app.py
├── vercel.json               how Vercel builds frontend/, routes /api, and the security headers
├── requirements.txt          the backend's one Python dependency (Postgres driver), for Vercel
└── data/                     your local database (never committed)
```

Three things sit at the top level because Vercel only looks for them there: `api/`, `vercel.json` and `requirements.txt`.

**How a click becomes saved data.** A page in `frontend/src/views/` calls a function in `frontend/src/lib/store.ts`. The store changes the data in memory and the screen redraws at once. It then sends the change to `/api/...` in the background, one request at a time and in order. On your computer `backend/server.py` receives it; on Vercel `api/index.py` does. Both hand it to `handle()` in `backend/app.py`, which works out who is signed in from the login cookie and reads or writes only that account's rows. If a save fails, the planner says so and reloads what the server has.

A row can be edited, ticked or deleted before the server has even given it an id.
