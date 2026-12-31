# Inventory chatbot

Ask what clothes and shoes the kids have at home, by size, color, season or a loose description.

## Status

- [x] **1. Search:** pgvector database, CSV import, search from the command line
- [x] **2. Chat API:** Claude answers questions using the search
- [x] **3. Chat page:** React, designed for phones
- [ ] **4. Online:** hosting, family password, CSV re-upload

## Run it

Needs Docker and Node 22 or newer.

```bash
npm install
npm run db
npm run import -- data/sample-inventory.csv
npm run search -- "blue shoes size 28"
```

To chat with Claude, copy `.env.example` to `.env`, put your
[Anthropic API key](https://platform.claude.com/settings/keys) in it, and run:

```bash
npm run chat
```

For the chat page, run `npm run dev:server` and `npm run dev:web` in two terminals and open
<http://localhost:5173>. The page is in Hebrew when the phone or browser is, and in English otherwise.

The first import downloads the embedding model (about 470 MB) to `server/.models`.

## Your own data

Save your file as `data/inventory.csv` (git ignores it) with the same columns as
`data/sample-inventory.csv`, then run
`npm run import -- data/inventory.csv`, or press "Update list" on the page. Each import **replaces** the whole inventory, so the
CSV is always the source of truth. If any row is invalid, nothing changes and every problem is
listed with its line number.

| Column                       | Values                                                    |
| ---------------------------- | --------------------------------------------------------- |
| `id`                         | Any unique value                                          |
| `child`, `type`              | Any text                                                  |
| `category`                   | `clothes`, `shoes` or `accessories`                       |
| `size`, `color`              | One value, or several separated by `/`, such as `104/110` |
| `season`                     | `summer`, `winter` or `all`                               |
| `quantity`                   | Whole number                                              |
| `brand`, `location`, `notes` | Any text, or empty. Good notes make loose searches better |

## How search works

Child, category, type, size, color, season and brand are exact SQL filters. A loose description
("something warm for rain") is compared by meaning with pgvector and only affects the order. The
embedding model runs locally and is multilingual.

## How the chat works

`POST /api/chat` takes the conversation so far, `{"messages": [{"role": "user", "text": "..."}]}`, and
returns `{"reply": "..."}`. The server stores no conversations: the page
keeps the chat in the browser until "New chat" is pressed. Claude can see the inventory only through the
search above, and it is told which children, types, colors and brands exist, so a question in another language
still finds the right items.

## Put it online

The `Dockerfile` builds one image with the server, the page and the embedding model. It runs on any host that
offers 2 GB of memory and HTTPS, next to any Postgres that has pgvector. Configure it with environment variables,
and enter the secret ones in the host's own settings, never in this repository:

| Variable            | Secret | Meaning                                                                     |
| ------------------- | ------ | --------------------------------------------------------------------------- |
| `APP_PASSWORD`      | Yes    | The family password, at least 10 characters. Changing it signs everyone out |
| `ANTHROPIC_API_KEY` | Yes    | Pays for the answers                                                        |
| `DATABASE_URL`      | Yes    | `postgres://...`. The tables are created on the first start                 |
| `DAILY_QUESTIONS`   | No     | Questions per day for the whole family, 100 by default                      |

Run a single instance, because wrong passwords are counted in its memory: 20 in an hour lock the sign-in, while
phones that are already signed in keep working. Also set a monthly spending limit in the
[Claude Console](https://platform.claude.com/settings/limits).

Then sign in and press "Update list" to upload your CSV. Without `APP_PASSWORD` the server only accepts
connections from its own computer.

## Tests

Everything needs `npm run db` first, except the unit and component tests.

| Level               | Command                    | What it covers                                                | Where                     |
| ------------------- | -------------------------- | ------------------------------------------------------------- | ------------------------- |
| Unit                | `npm run test:unit`        | Pure logic: CSV rules, sign-in, question parsing              | `server/test/unit`        |
| Integration and API | `npm run test:integration` | Search and HTTP endpoints on real pgvector and the real model | `server/test/integration` |
| Component           | `npm run test:component`   | React components with a fake API                              | `web/test`                |
| E2E                 | `npm run test:e2e`         | The built app in a browser, phone and desktop                 | `e2e`                     |

`npm run check` runs everything. Tests create their own `test_*` databases and never touch your
inventory. On your own computer, run `npx playwright install chromium` once before the E2E tests.

## Quality gates

Each milestone gets its own branch, `milestone/<number>-<name>`, and a pull request into `main`. It is
merged only when the **Quality gate** check is green, and the next milestone branches from the new `main`.

The gate needs all of these to pass:

- Lint and formatting (`npm run format` fixes most problems) and type checks
- No known high or critical vulnerabilities in production dependencies
- Unit, integration, API, component and E2E tests
- The Docker image builds, starts, and lets nobody in without the password
- Coverage of at least 90% of statements, functions and lines and 80% of branches, in server and web

These tests never call the paid Claude API: they use a fake Claude (`server/test/fake-claude.ts`). To check real
answers after changing the prompt or the model, run `npm run test:live`. It needs an API key and is not part of
the gate.
