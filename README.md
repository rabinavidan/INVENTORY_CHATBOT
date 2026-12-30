# Inventory chatbot

Ask what clothes and shoes the kids have at home, by size, color, season or a loose description.

## Status

- [x] **1. Search:** pgvector database, CSV import, search from the command line
- [ ] **2. Chat API:** Claude answers questions using the search
- [ ] **3. Chat page:** React, designed for phones
- [ ] **4. Online:** hosting, family password, CSV re-upload

## Run it

Needs Docker and Node 22 or newer.

```bash
docker compose up -d --wait
cd server
npm install
npm run import -- ../data/sample-inventory.csv
npm run search -- "blue shoes size 28"
```

The first import downloads the embedding model (about 470 MB) to `server/.models`.

## Your own data

Save your file as `data/inventory.csv` (git ignores it) with the same columns as
`data/sample-inventory.csv`, then import it. Each import **replaces** the whole inventory, so the
CSV is always the source of truth. If any row is invalid, nothing changes and every problem is
listed with its line number.

| Column | Values |
|---|---|
| `id` | Any unique value |
| `child`, `type` | Any text |
| `category` | `clothes`, `shoes` or `accessories` |
| `size`, `color` | One value, or several separated by `/`, such as `104/110` |
| `season` | `summer`, `winter` or `all` |
| `quantity` | Whole number |
| `brand`, `location`, `notes` | Any text, or empty. Good notes make loose searches better |

## How search works

Child, category, type, size, color, season and brand are exact SQL filters. A loose description
("something warm for rain") is compared by meaning with pgvector and only affects the order. The
embedding model runs locally and is multilingual.

## Tests

With the database running, in `server`: `npm test` and `npm run typecheck`. Tests use their own database.
