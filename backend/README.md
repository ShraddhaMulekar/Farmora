# 85 East — Backend

Backend for the 85 East project. This folder is the `backend/` half of the
[85-East](../README.md) repo; the React Native app lives in `../mobile-app/`.

## Tech stack

The live backend is the TypeScript Worker in `src/`:

- Cloudflare Workers — the runtime the API is deployed to
- Hono — the web framework (same routes and response shapes FastAPI served)
- **Cloudflare D1 — the database.** D1 is Cloudflare's own SQL (SQLite)
  store, reached through a binding declared in `wrangler.toml`. There is no
  connection string, no connection pool and no IP allowlist to maintain.
  The tables live in [`schema.sql`](./schema.sql).
- Firebase Admin (via REST + `jose`) — verifies ID tokens on protected routes
- Zod — request validation, in place of Pydantic

`app/` still holds the original FastAPI + MongoDB implementation. It is
retired: it is kept for reference and is **not** what serves traffic. Anything
below that mentions `uvicorn`, port `8000` or Motor applies to that older app
only.

### Why SQL and not MongoDB

The API used to talk to MongoDB Atlas over a socket. On Cloudflare that costs a
TCP + TLS + SCRAM handshake on every cold request (~300ms against this cluster),
which is why the whole app previously had to live inside a Durable Object just to
keep one connection pool warm. D1 is part of the platform, so it removed both
the round-trip cost and the Durable Object.

The data model changed shape in the move. Mongo stored one document per user with
an array inside it (all of a user's addresses, cart lines, tickets and wallet
transactions). Those arrays are now their own tables with a row each, which is
what makes a single-statement upsert or a guarded debit possible — see the
comments in `src/services/wallet.ts` for the one place that matters most.

## Project structure

The Worker — the part that runs in production:

```
backend/
├── schema.sql               Every table, index and constraint. The one file
│                            that defines what the database looks like.
├── wrangler.toml            Worker config: the D1 binding, vars, and the
│                            Durable Object migration history
├── src/
│   ├── index.ts             The Worker entrypoint (just exports the app)
│   ├── app.ts               Hono app — CORS, the D1 binding handoff, routes,
│   │                        and the {"detail": ...} error envelope
│   ├── types.ts             Env (bindings + secrets) and the Hono context
│   ├── lib/
│   │   ├── d1.ts            Small helpers over the D1 binding + the column
│   │   │                    readers that turn SQL rows into typed responses
│   │   ├── auth.ts          requireUser — the Firebase ID token middleware
│   │   ├── firebase.ts      Token verification and Admin REST calls
│   │   ├── http.ts          httpError / as503 — FastAPI-compatible errors
│   │   └── validate.ts      Zod body parsing, with Pydantic's null handling
│   ├── routes/              One file per resource; thin HTTP translators
│   └── services/            All the SQL, one file per resource
└── scripts/
    └── migrate-mongo-to-d1.mjs   One-time export of the old Mongo data
```

And the retired FastAPI app, kept for reference:

```
backend/
├── app/
│   ├── main.py              Application entry point — creates the FastAPI
│   │                        app, wires up CORS, manages the MongoDB
│   │                        connection lifecycle, and includes every
│   │                        router. No business logic lives here.
│   ├── core/
│   │   └── config.py        Typed settings loaded from .env (pydantic-settings)
│   │   └── firebase.py      Firebase Admin SDK initialization
│   │   └── security.py      get_current_user - the auth dependency that
│   │                        verifies a Firebase ID token
│   ├── db/
│   │   └── mongodb.py       Motor client setup — connect/close + a
│   │                        get_database() dependency routes use to
│   │                        reach MongoDB
│   ├── models/
│   │   └── user.py          UserDocument — the exact shape a user takes
│   │                        once stored in MongoDB's `users` collection
│   ├── schemas/
│   │   └── user.py          UserCreate / UserResponse — the HTTP request
│   │                        and response shapes for the /users API
│   ├── services/
│   │   └── user_service.py  Business logic for user profiles (create,
│   │                        look up by uid) — no HTTP, no route code
│   └── api/
│       └── routes/
│           ├── health.py         The /health endpoint (process liveness only)
│           ├── db_health.py      The /health/db endpoint (proves MongoDB is reachable)
│           ├── firebase_health.py The /health/firebase endpoint (proves the
│           │                     Admin SDK initialized — not a login check)
│           ├── protected.py      GET /protected/ping — proves token
│           │                    verification works, nothing else
│           └── users.py          POST /users, GET /users/me — save/read a
│                                 user's profile after Firebase authentication
├── .env                     Local environment values (gitignored, per-developer)
├── .env.example             Template for .env — safe to commit, no real secrets yet
├── firebase-service-account.json  Firebase Admin credential (gitignored,
│                                  you add this yourself — see below)
├── .gitignore
├── requirements.txt         Exact dependency versions
└── README.md
```

Why `models/`, `schemas/`, and `services/` are separate folders instead of
one file: `app/models/user.py` describes what's actually stored in
MongoDB, `app/schemas/user.py` describes what the HTTP API accepts and
returns (today they happen to look almost identical, but they're allowed
to drift — e.g. a future internal-only field would go in the model but
never the response schema), and `app/services/user_service.py` holds the
actual decision-making ("does this user already exist?") so that routes
in `app/api/routes/` stay thin translators between HTTP and this layer.

## Running the Worker locally

From inside `backend/`:

```sh
npm install
npm run db:schema     # creates the tables in the local dev database
npm run dev           # http://127.0.0.1:8787
```

`npm run dev` runs the real Worker against a local SQLite file that stands in for
D1 (kept under `.wrangler/`, gitignored). Nothing touches the deployed database.
`npm run db:schema` is safe to re-run; every statement in `schema.sql` is
`IF NOT EXISTS`, which is also how you add a table later.

Useful while developing:

```sh
npm run typecheck                                   # tsc --noEmit
npx wrangler d1 execute east85-db --local --command "SELECT * FROM products"
npm run db:console "SELECT COUNT(*) FROM orders"    # same, against production
```

The local database starts empty, so `/products` and `/home` answer with nothing
until you insert a few rows yourself.

## Setting up Cloudflare D1 (one time, per environment)

```sh
npx wrangler login                    # opens a browser
npx wrangler d1 create east85-db      # prints a database_id
```

Paste that id into `wrangler.toml` as `database_id`, then create the tables in
the deployed database:

```sh
npm run db:schema:remote
```

That's the whole setup. D1 has no users, passwords or network rules to
configure: the `[[d1_databases]]` binding in `wrangler.toml` is what grants this
Worker — and only this Worker — access.

## Migrating the existing MongoDB data

`scripts/migrate-mongo-to-d1.mjs` exports what is already in Atlas as SQL. It
reads `MONGODB_URI` / `MONGODB_DB_NAME` from `.env`, opens Mongo read-only, and
writes numbered files into `d1-import/` (gitignored — they contain real customer
data). It sends nothing to Cloudflare; you review the files and apply them.

```sh
npm run db:migrate-from-mongo
# then, in filename order:
Get-ChildItem ./d1-import/*.sql | Sort-Object Name | ForEach-Object {
  npx wrangler d1 execute east85-db --remote --file=$_.FullName }
```

Two things worth knowing before you run it:

- **The order of the files matters.** `wallet_transactions` has a foreign key to
  `wallets`, and `order_items` to `orders`, so `07` must land before `08` and
  `09` before `10`.
- **Wallet balances are reconciled, not just copied.** In the new schema
  `wallets.balance` is derived from the transaction ledger. If a Mongo wallet's
  stored balance disagrees with the sum of its successful transactions, the
  script emits an explicit adjusting transaction for the difference and warns
  about it, so the user's visible balance does not move. Read those warnings.

Every statement is `INSERT OR IGNORE` against a natural key, so applying a file
twice imports each row once. Once you're satisfied the data is across, `mongodb`
can come out of `devDependencies` and the Atlas cluster can be shut down.

## Running the retired FastAPI app (reference only)

From inside `backend/`:

```sh
# 1. Create and activate a virtual environment (keeps this project's
#    Python packages separate from anything else on your machine)
python -m venv venv

# macOS/Linux
source venv/bin/activate
# Windows (PowerShell)
venv\Scripts\Activate.ps1

# 2. Install dependencies
pip install -r requirements.txt

# 3. Copy the environment template and adjust if needed
cp .env.example .env      # Windows: copy .env.example .env

# 4. Run the server (auto-reloads on code changes)
uvicorn app.main:app --reload
```

The API is now running at `http://127.0.0.1:8000`. FastAPI also gives you
interactive API docs for free at `http://127.0.0.1:8000/docs`.

## Setting up MongoDB (only for the retired FastAPI app)

The Worker does not read any of this — see "Setting up Cloudflare D1" above.
`MONGODB_URI` is still needed by `app/` and by the one-time export script.

Pick whichever is easier for you right now — the Python app doesn't care, it
just reads `MONGODB_URI` from `.env`:

**Option A — MongoDB Atlas (free tier, no local install, recommended)**
1. Create a free cluster at [mongodb.com/cloud/atlas](https://www.mongodb.com/cloud/atlas).
2. Under **Database Access**, create a database user (username + password).
3. Under **Network Access**, add your current IP (or `0.0.0.0/0` for
   easy local development — tighten this before going to production).
4. Click **Connect → Drivers**, copy the connection string, and put it
   in `.env` as `MONGODB_URI` — it looks like:
   `mongodb+srv://<user>:<password>@<cluster-name>.mongodb.net/`

**Option B — Local MongoDB**
Install MongoDB Community Server for your OS from
[mongodb.com/try/download/community](https://www.mongodb.com/try/download/community)
and start it. The default `.env` value
(`mongodb://localhost:27017`) already points at a local instance running
on the default port — no changes needed.

## Setting up the Firebase Admin SDK

⚠️ **The file you download here is a real secret** — not like the mobile
app's `google-services.json` (which only identifies a project and is
safe to commit). This one grants full administrative access to the
Firebase project. Never commit it, never paste its contents into a chat
or ticket, and never share it outside the team.

1. Go to [Firebase Console](https://console.firebase.google.com) → your
   project ("85 East") → the gear icon → **Project settings**.
2. Open the **Service accounts** tab.
3. Click **Generate new private key** → confirm. A JSON file downloads.
4. Move that file into `backend/` and rename it to match `.env`'s
   `FIREBASE_CREDENTIALS_PATH` — by default that's
   `firebase-service-account.json`.
5. That's it — no code changes needed. `.gitignore` already excludes
   this exact filename, so it won't accidentally get committed.

If you skip this step for now, the rest of the API still works fine —
`/health` and `/health/db` are unaffected. Only `/health/firebase` will
report that it isn't configured yet.

## Testing the /health endpoint with Thunder Client

[Thunder Client](https://www.thunderclient.com/) is a lightweight REST
client that runs inside VS Code (Extensions → search "Thunder Client" →
Install).

> The URLs in this and the following sections use port `8000`, the retired
> FastAPI app's port. The Worker serves the same routes on
> `http://127.0.0.1:8787` under `npm run dev`, or at your `workers.dev` URL once
> deployed — swap the host and everything below still applies.

1. Open the Thunder Client icon in VS Code's sidebar.
2. Click **New Request**.
3. Set the method to **GET** and the URL to `http://127.0.0.1:8000/health`.
4. Click **Send**.
5. You should get back a `200 OK` response with this JSON body:
   ```json
   { "status": "ok" }
   ```

If you're testing from a physical phone (not an emulator) on the same
Wi-Fi network instead of from your computer, replace `127.0.0.1` with
your computer's local network IP address (e.g. `http://192.168.1.20:8000/health`),
and start uvicorn with `--host 0.0.0.0` so it accepts connections from
other devices on the network.

## Testing the /health/db endpoint (verifies the database)

Same idea as above, against a different URL:

1. In Thunder Client, **New Request** → **GET** → `http://127.0.0.1:8787/health/db` → **Send**.
2. If the database answers, you'll get `200 OK`:
   ```json
   { "status": "ok", "database": "east85-db" }
   ```
   The endpoint runs `SELECT 1`, so a `200` means the binding really did reach a
   database — not just that the config parsed.
3. If it can't, you'll get `503 Service Unavailable` with a `detail` message
   explaining what went wrong. Against the deployed Worker the usual cause is a
   `database_id` in `wrangler.toml` that doesn't match a real database; locally,
   it's forgetting `npm run db:schema`.

## Testing the /health/firebase endpoint (verifies Firebase Admin SDK initialization)

1. In Thunder Client, **New Request** → **GET** → `http://127.0.0.1:8000/health/firebase` → **Send**.
2. If the service account key loaded correctly, you'll get `200 OK`:
   ```json
   { "status": "ok", "project_id": "east-504114" }
   ```
   (`project_id` should match your actual Firebase project ID — a good
   sanity check that the key belongs to the right project.)
3. If it's not configured yet (no file at `FIREBASE_CREDENTIALS_PATH`,
   or an invalid one), you'll get `503 Service Unavailable` explaining
   that. That's expected until you've completed the "Setting up the
   Firebase Admin SDK" steps above — it does not mean anything else is
   broken.

This endpoint only proves the SDK is set up correctly. It does not check
a login, a token, or a user.

## Testing the /protected/ping endpoint (verifies ID token authentication)

This one needs a *real* Firebase ID token - not the service account key
(that identifies the *server*; an ID token identifies a *signed-in
user*, and is what the mobile app will eventually send with every
request). You have two ways to get one to test with right now, before
the mobile app has a working Login screen wired up to Firebase:

**Option A — Firebase's own testing tool (quickest)**
1. In Firebase Console → your project → **Authentication** → **Users** tab,
   click **Add user** and create a test user with an email + password.
2. Open this page in a browser, filling in your project's Web API key
   (Project Settings → General → "Web API Key") and that test user's
   email/password:
   ```
   https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=YOUR_WEB_API_KEY
   ```
   Send it as a POST request (Thunder Client works fine for this too)
   with this JSON body:
   ```json
   { "email": "test@example.com", "password": "yourpassword", "returnSecureToken": true }
   ```
3. The response includes an `"idToken"` field - a long string. That's a
   real, valid Firebase ID token, good for about an hour.

**Option B — From the mobile app**, once Firebase Authentication is
wired up there: sign in, then log `await auth().currentUser.getIdToken()`
to the console and copy it.

**Testing the endpoint:**

1. **Without a token** — Thunder Client → **New Request** → **GET** →
   `http://127.0.0.1:8000/protected/ping` → **Send** (no Authorization
   header). Expect `401 Unauthorized`:
   ```json
   { "detail": "Missing bearer token. Send 'Authorization: Bearer <Firebase ID token>'." }
   ```
2. **With a token** — same request, but add a header:
   `Authorization: Bearer <paste the idToken here>`. Expect `200 OK`:
   ```json
   { "message": "You are authenticated.", "uid": "...", "email": "test@example.com" }
   ```
3. **With a garbage token** — set the header to
   `Authorization: Bearer not-a-real-token` and send. Expect
   `401 Unauthorized` with `"detail": "Invalid authentication token."`.

You can also test all of this from `/docs` directly — FastAPI shows a
padlock icon next to `/protected/ping` and an **Authorize** button at
the top of the page where you can paste a token once and it's reused
for every request you try from there.

## Testing the /users API (saving and reading a profile)

Both routes need the same real Firebase ID token as `/protected/ping`
above (see the two options there if you don't have one yet). Add it as
an `Authorization: Bearer <idToken>` header on every request below, or
paste it once into `/docs`'s **Authorize** button and reuse it there.

1. **Create your profile** — Thunder Client → **New Request** → **POST**
   → `http://127.0.0.1:8000/users` → add the Authorization header →
   **Body** → JSON:
   ```json
   { "display_name": "Shraddha" }
   ```
   Send it. Expect `200 OK`:
   ```json
   {
     "uid": "…",
     "email": "test@example.com",
     "display_name": "Shraddha",
     "created_at": "2026-…"
   }
   ```
   `display_name` is optional — you can send `{}` as the body instead
   and it'll be saved as `null`.
2. **Call it again** — send the exact same request a second time. You
   still get `200 OK` with the same profile back, unchanged — this
   confirms the "safe to call more than once" behavior from
   `user_service.create_user` (it does not create a duplicate or error).
3. **Read your profile** — **New Request** → **GET** →
   `http://127.0.0.1:8000/users/me` → add the Authorization header →
   **Send**. Expect the same `200 OK` body as step 1.
4. **Read before ever creating** — if you test `GET /users/me` with a
   *different* test user's token who has never called `POST /users`,
   expect `404 Not Found`:
   ```json
   { "detail": "No profile found for this account yet. Call POST /users first." }
   ```
5. **Without a token** — either route, no Authorization header. Expect
   the same `401 Unauthorized` behavior as `/protected/ping`, since both
   routes use the exact same `get_current_user` dependency.

## Deploying

The Worker deploys straight to Cloudflare's free plan. No Docker, no container,
no Workers Paid plan — those were only needed while the API was FastAPI in a
container talking to Mongo over a socket.

**One-time setup:**

1. From `backend/`, install the tooling: `npm install`
2. Log in to Cloudflare: `npx wrangler login` (opens a browser).
3. Create the database and load the schema — see "Setting up Cloudflare D1"
   above. `database_id` in `wrangler.toml` must be filled in or the deploy will
   fail.
4. Set the secrets (never committed — these live only in Cloudflare):
   ```sh
   npx wrangler secret put CORS_ORIGINS
   npx wrangler secret put RAZORPAY_KEY_ID
   npx wrangler secret put RAZORPAY_KEY_SECRET

   # Firebase needs the *entire* service account JSON as one string:
   npx wrangler secret put FIREBASE_CREDENTIALS_JSON < firebase-service-account.json
   ```
   There is no database secret to set. Access to D1 comes from the binding in
   `wrangler.toml`, not from a credential.

**Deploying (every time after that):**

```sh
npm run deploy
```

Wrangler prints your live URL — something like
`https://east85-backend.<your-subdomain>.workers.dev`. Update the mobile app's
`mobile-app/.env` to point `API_BASE_URL` at that URL (with `https://`, no
port), then restart Metro with `--reset-cache` and reload the app.

`schema.sql` is **not** applied by `npm run deploy`. Deploying code and changing
the database are separate steps on purpose; after adding a table, run
`npm run db:schema:remote` as well.

### Upgrading from the previous deployment

The first deploy after this change replays a Durable Object migration (`v3` in
`wrangler.toml`) that deletes the `Api` class the Mongo connection pool used to
live in. That is expected, and it is the reason the older migration entries must
stay in the file: Cloudflare replays the whole history to work out what changed.

`MONGODB_URI` and `MONGODB_DB_NAME` are no longer read by anything deployed.
Delete them once you're happy with the new deployment:

```sh
npx wrangler secret delete MONGODB_URI
npx wrangler secret delete MONGODB_DB_NAME
```
