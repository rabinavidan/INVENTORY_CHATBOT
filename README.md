# Kids' closet: a RAG chatbot over a family inventory

[![Quality gate](https://github.com/rabinavidan/inventory_chatbot/actions/workflows/quality-gate.yml/badge.svg)](https://github.com/rabinavidan/inventory_chatbot/actions/workflows/quality-gate.yml)

"Does Noa have rain boots, and where are they?" Ask in English or Hebrew, from a phone. Claude searches a
PostgreSQL + pgvector database and answers only from what is really in the closet.

![The chat on three phones: example questions, an English conversation, and a Hebrew one in dark mode](docs/images/banner.png)

**Stack:** TypeScript · React · Fastify · PostgreSQL + pgvector · Claude with tool use · local multilingual
embeddings · Vitest · Playwright · Docker · GitHub Actions

**Runs on:** Windows, macOS and Linux. Use it from any browser, including iPhone and Android phones.

## What this project demonstrates

| AI engineering topic               | How it is done here                                                        | Code                                                               |
| ---------------------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Agentic RAG                        | Claude decides when and how to search, and can search again                | [`chat.ts`](server/src/chat.ts)                                    |
| Hybrid retrieval                   | Exact SQL filters decide what matches, vectors decide the order            | [`inventory.ts`](server/src/inventory.ts)                          |
| Embeddings                         | A multilingual model that runs locally, with no API and no cost            | [`embeddings.ts`](server/src/embeddings.ts)                        |
| Grounding                          | Every fact comes from a tool result, and "we don't have that" is an answer | [`chat.ts`](server/src/chat.ts)                                    |
| Retrieval evaluation               | A repeatable benchmark against a keyword baseline                          | [`retrieval.ts`](server/test/eval/retrieval.ts)                    |
| Testing a non-deterministic system | A scripted Claude in the quality gate, the real one in a separate suite    | [`fake-claude.ts`](server/test/fake-claude.ts)                     |
| Cost and abuse control             | Daily question limit, short history, sign-in lock                          | [`usage.ts`](server/src/usage.ts), [`auth.ts`](server/src/auth.ts) |

## Architecture

```mermaid
flowchart LR
  phone["Phone or browser<br/>React"]
  csv[("CSV file")]

  subgraph computer["Your computer"]
    api["Fastify API<br/>sign-in, daily limit"]
    agent["Chat agent<br/>tool loop"]
    search["Hybrid search"]
    model["Embedding model<br/>384 dimensions"]
    db[("PostgreSQL<br/>+ pgvector")]
  end

  claude["Claude API"]

  phone -->|"question + recent chat"| api
  api --> agent
  agent <-->|"messages, tool calls"| claude
  agent -->|"search_inventory"| search
  search -->|"question text"| model
  search -->|"filters + vector"| db
  csv -->|"upload, checked row by row"| api
  api -->|"item descriptions"| model
  api -->|"items + vectors"| db

  style claude fill:#d97757,color:#fff,stroke:#b85c3e
  style db fill:#336791,color:#fff,stroke:#24506f
  style model fill:#6b4fbb,color:#fff,stroke:#523a96
```

Everything runs on one computer. Only the questions, the recent chat and the search results go to the Claude API.

## What happens when you ask a question

```mermaid
sequenceDiagram
  autonumber
  actor Parent
  participant Page as React page
  participant API as Fastify API
  participant Claude
  participant DB as pgvector

  Parent->>Page: It is raining. What can Noa wear on her feet?
  Page->>API: POST /api/chat with the conversation
  API->>API: Signed in? Below the daily limit?
  API->>DB: Which children, types, colors and brands exist?
  API->>Claude: Question + those values + search tool
  loop Until Claude can answer
    Claude-->>API: search_inventory(child: Noa, category: shoes, query: rain)
    API->>API: Turn "rain" into a vector
    API->>DB: Filter exactly, sort by meaning
    DB-->>API: Matching items, best first
    API->>Claude: Results as JSON
  end
  Claude-->>API: Noa's red rain boots, in the balcony cabinet
  API-->>Page: Reply
  Page-->>Parent: Shown, and kept in this browser
```

The tool call is an example: Claude chooses the filters itself, and may search more than once.

## Hybrid search

A vector search alone is bad at facts: size 28 and size 29 mean almost the same to an embedding model. Filters
alone are bad at intent: no column says "good for rain". So each does what it is good at.

```mermaid
flowchart TB
  q["blue shoes for a party, size 28"]
  q --> f["<b>Exact filters in SQL</b><br/>category = shoes<br/>color = blue, size = 28"]
  q --> v["<b>Meaning</b><br/>'for a party' as a vector"]
  f -->|"decides what matches"| r["Matching items"]
  v -->|"decides the order"| r
  r --> a["Blue ballet flats, size 28,<br/>'for parties', shoe rack"]

  style f fill:#336791,color:#fff,stroke:#24506f
  style v fill:#6b4fbb,color:#fff,stroke:#523a96
  style a fill:#2e7d4f,color:#fff,stroke:#1f5a38
```

### Does searching by meaning help?

`npm run eval` asks 20 loose questions, such as "keeps feet dry in puddles" and "בגד ים לבריכה", and checks
where the right item lands. No filters and no Claude are involved, so it measures only the ranking.

| Questions  | Method                        | Right item first | In the top 3 | MRR      |
| ---------- | ----------------------------- | ---------------- | ------------ | -------- |
| 12 English | Keywords (Postgres full text) | 5                | 5            | 0.42     |
| 12 English | **Meaning (pgvector)**        | **10**           | **12**       | **0.89** |
| 8 Hebrew   | Keywords (Postgres full text) | 0                | 0            | 0.00     |
| 8 Hebrew   | **Meaning (pgvector)**        | **8**            | **8**        | **1.00** |

The data is in English, so keywords cannot match a Hebrew question at all. This is a small test on 20 sample
items, written by the project itself: good for comparing methods and catching regressions, not proof of quality on
other data.

## Examples

These are typical questions and what a right answer contains, based on the
[sample data](data/sample-inventory.csv). `npm run test:live` checks questions like these against the real Claude.

| Question                                      | What it takes                 | A right answer                         |
| --------------------------------------------- | ----------------------------- | -------------------------------------- |
| Do we have blue shoes in size 28?             | Exact filters                 | Noa's ballet flats, on the shoe rack   |
| It is raining, what can Noa wear on her feet? | Meaning + filter              | Red rain boots, in the balcony cabinet |
| Does Noa have a coat? _then_ And Adam?        | Remembering the conversation  | Adam's black ski jacket, size 134      |
| How many t-shirts does Adam have?             | Reading the quantity          | 3                                      |
| Where is the yellow raincoat in size 92?      | Not making things up          | There isn't one                        |
| איפה המעיל של נועה?                           | Hebrew question, English data | The blue coat, answered in Hebrew      |
| Write a poem about the stock market           | Staying on topic              | A short note on what it can help with  |

Search also works from the terminal, without Claude:

```console
$ npm run search -- "blue shoes size 28"
Exact filters: { size: '28', category: 'shoes', color: 'blue' }
Showing 1 of 1
┌─────────┬───────┬────────────────┬────────┬────────┬─────────────┬──────────┬───────────────┬──────┬────────┐
│ (index) │ child │ type           │ season │ brand  │ location    │ quantity │ notes         │ size │ color  │
├─────────┼───────┼────────────────┼────────┼────────┼─────────────┼──────────┼───────────────┼──────┼────────┤
│ 0       │ 'Noa' │ 'ballet flats' │ 'all'  │ 'Zara' │ 'shoe rack' │ 1        │ 'for parties' │ '28' │ 'blue' │
└─────────┴───────┴────────────────┴────────┴────────┴─────────────┴──────────┴───────────────┴──────┴────────┘
```

## The pages

| Sign in                                                    | Chat                                                             | Hebrew, right to left                                                 | Update the list                                                     |
| ---------------------------------------------------------- | ---------------------------------------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------- |
| ![Asking for the family password](docs/images/sign-in.png) | ![A conversation about rain boots](docs/images/chat-english.png) | ![The same page in Hebrew and dark mode](docs/images/chat-hebrew.png) | ![A CSV with mistakes, listed by line](docs/images/update-list.png) |

The page follows the phone's language and dark mode, and a bad CSV changes nothing and lists every problem.

<sub>Made with `npm run screenshots` from the running app on the sample data. The chat answers are scripted unless
`ANTHROPIC_API_KEY` is set.</sub>

## Run it

It works the same on Windows, macOS and Linux, because the app and its database run in Docker. You need an
[Anthropic API key](https://platform.claude.com/settings/keys) for the chat, and these programs:

|               | Windows                                                                                                   | macOS                                                                        |
| ------------- | --------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Version       | 11, or 10 (22H2)                                                                                          | The current one or the two before it, on Apple silicon or Intel              |
| Docker        | [Docker Desktop](https://docs.docker.com/desktop/setup/install/windows-install/) with WSL 2 (the default) | [Docker Desktop](https://docs.docker.com/desktop/setup/install/mac-install/) |
| Node 22+, Git | `winget install OpenJS.NodeJS.LTS Git.Git`                                                                | `brew install node git`                                                      |
| Terminal      | PowerShell                                                                                                | Terminal                                                                     |

On Linux, use Docker Engine with the Compose plugin. Start Docker, then in the project folder:

```bash
cp .env.example .env
```

Put your API key and a family password of at least 10 characters in `.env`, then:

```bash
npm run app
```

Open <http://localhost:8080>, sign in, press "Update list" and choose `data/sample-inventory.csv`. The first build
downloads the embedding model and takes a few minutes. The app uses about 1 GB of memory.

To stop, run `docker compose --profile app stop`. Your list is kept.

### On an iPhone or Android phone

1. Find your computer's address on the home network:
   - Windows: run `ipconfig` and look for "IPv4 Address" under your Wi-Fi or Ethernet adapter.
   - macOS: run `ipconfig getifaddr en0`. If it prints nothing, try `en1`.
2. Connect the phone to the same Wi-Fi and open `http://<that address>:8080`.
3. To keep it like an app, choose "Add to Home Screen" in the browser's menu.

The computer has to be on and awake. This is plain HTTP, so use it only on a network you trust.

### If something doesn't work

| Problem                                                  | What to do                                                                                                      |
| -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| "Cannot connect to the Docker daemon", or a missing pipe | Start Docker Desktop and wait until it says it is running                                                       |
| Windows: "npm.ps1 cannot be loaded"                      | PowerShell blocks scripts. Type `npm.cmd` instead of `npm`                                                      |
| Windows: works on the computer, but not on the phone     | Set the Wi-Fi to "Private network", and allow Docker Desktop in Windows Firewall                                |
| macOS: works on the computer, but not on the phone       | In System Settings → Network → Firewall, allow incoming connections for Docker                                  |
| "Port is already allocated"                              | Another program uses port 8080 or 5433. Stop it, or change the first number of the port in `docker-compose.yml` |
| Hebrew looks broken, or "The file is not UTF-8"          | In Excel, save the file as "CSV UTF-8 (Comma delimited)"                                                        |

### For development

This runs the code directly on your computer, on Windows, Linux or a Mac with Apple silicon. On an Intel Mac use
`npm run app` instead: the embedding library has no version for it.

```bash
npm install
npm run db
npm run import -- data/sample-inventory.csv
```

Then run `npm run dev:server` and `npm run dev:web` in two terminals and open <http://localhost:5173>. No password
is needed, because the server then only accepts connections from your own computer. `npm run chat` starts a chat
in the terminal.

### Settings in `.env`

| Variable            | Meaning                                                |
| ------------------- | ------------------------------------------------------ |
| `ANTHROPIC_API_KEY` | Pays for the answers                                   |
| `APP_PASSWORD`      | The family password. Changing it signs everyone out    |
| `DAILY_QUESTIONS`   | Questions per day for the whole family, 100 by default |

### Your own data

Save your file as `data/inventory.csv` (git ignores it) with the same columns as the sample, and upload it on the
page. Each upload **replaces** the whole list, so the CSV is always the source of truth.

| Column                       | Values                                                    |
| ---------------------------- | --------------------------------------------------------- |
| `id`                         | Any unique value                                          |
| `child`, `type`              | Any text                                                  |
| `category`                   | `clothes`, `shoes` or `accessories`                       |
| `size`, `color`              | One value, or several separated by `/`, such as `104/110` |
| `season`                     | `summer`, `winter` or `all`                               |
| `quantity`                   | Whole number                                              |
| `brand`, `location`, `notes` | Any text, or empty. Good notes make loose searches better |

## Testing an AI application

Claude's answers vary and cost money, so the tests are split by what they need to prove.

```mermaid
flowchart LR
  subgraph gate["Quality gate: every pull request, free, repeatable"]
    direction TB
    static["Lint, types, audit"]
    unit["Unit + API tests<br/>real pgvector, real embeddings,<br/>scripted Claude"]
    component["React component tests"]
    e2e["End-to-end tests<br/>Android, iPhone, desktop"]
    platforms["Windows and macOS<br/>tests, build, embedding model"]
    image["Docker image<br/>builds, starts, asks for password"]
  end
  subgraph manual["By hand, after changing the prompt or model"]
    direction TB
    live["Live tests<br/>real Claude"]
    eval["Retrieval benchmark"]
  end
  static & unit & component & e2e & platforms & image --> ok{"All green?"}
  ok -->|yes| merge["Ready to merge"]
  ok -->|no| fix["Fix first"]
  manual -.->|"informs"| merge

  style merge fill:#2e7d4f,color:#fff,stroke:#1f5a38
  style fix fill:#b3402e,color:#fff,stroke:#84291b
```

| Level               | Command                    | What it covers                                                | Where                     |
| ------------------- | -------------------------- | ------------------------------------------------------------- | ------------------------- |
| Unit                | `npm run test:unit`        | Pure logic: CSV rules, sign-in, question parsing              | `server/test/unit`        |
| Integration and API | `npm run test:integration` | Search and HTTP endpoints on real pgvector and the real model | `server/test/integration` |
| Component           | `npm run test:component`   | React components with a fake API                              | `web/test`                |
| End to end          | `npm run test:e2e`         | The built app as on Android, iPhone (WebKit) and desktop      | `e2e`                     |
| Live                | `npm run test:live`        | Real answers from the real Claude. Needs a key, costs money   | `server/test/live`        |
| Retrieval           | `npm run eval`             | Ranking quality against a keyword baseline                    | `server/test/eval`        |

`npm run check` runs everything in the gate except the dependency audit, the Docker image and the other operating
systems. Start the database first with `npm run db`, and once, run `npx playwright install chromium webkit`. Tests use their own `test_*` databases and
never touch your list. Server and web must each keep at least 90% coverage of statements, functions and lines, and
80% of branches.

The gate runs the code on Windows and macOS too, but not the database or Docker there: GitHub's machines for those
systems cannot run Linux containers. Those parts are tested on Linux, the same system the containers use everywhere.

Each milestone was built on its own branch and merged through a pull request with a green gate.

## Design decisions

<details>
<summary><b>Why RAG, when 20 items would fit in the prompt?</b></summary>

For 20 items, pasting the whole list into the prompt would work, and it is a fair alternative. Searching keeps the
cost of a question about the same as the list grows, makes exact questions ("size 28") the database's job rather than the model's,
and shows which items an answer is based on.

</details>

<details>
<summary><b>Why does Claude call a tool, instead of always searching first?</b></summary>

Classic RAG embeds the question, takes the nearest results and adds them to the prompt. "And Adam?" has nothing to
embed. Here Claude reads the conversation, turns it into filters plus a description, and can search again when the
first try finds nothing. The price is usually two or more model calls for each answer.

</details>

<details>
<summary><b>How does it avoid making things up?</b></summary>

- Claude sees the closet only through the search tool, and is told never to name an item, size or place that is not
  in the results.
- It is given the children, types, colors and brands that exist, so it filters by "blue", not "navy-ish".
- The meaning search only sorts and never hides items, so a poor ranking cannot turn into "we don't have it" while
  there are at most 20 matches. The total is always reported.
- Live tests ask for something that is not there.

This lowers the risk but does not remove it: nothing checks the final sentence against the results.

</details>

<details>
<summary><b>Why a local embedding model?</b></summary>

It is free, works offline, and keeps the item list out of one more service. The multilingual model matters most:
the data is in English and questions may be in Hebrew. The cost is about 1 GB of memory. An earlier candidate ranked
this data badly, which is why there is a benchmark.

</details>

<details>
<summary><b>Why pgvector, and why no vector index?</b></summary>

Filters and vectors are combined in one SQL query, in one database. Approximate indexes such as HNSW trade accuracy
for speed, and comparing a few hundred rows exactly is already fast. At hundreds of thousands of rows, an index would
be worth it.

</details>

<details>
<summary><b>What keeps the cost and the risk down?</b></summary>

- A daily limit on questions, counted in the database so that a restart does not reset it.
- Only the last 20 messages are sent, and each answer may take at most 8 rounds.
- The server stores no conversations. They stay in the browser.
- One shared password, a signed session cookie that scripts cannot read, and a lock after 20 wrong tries in an hour.
- The tool can only read, and its values are always SQL parameters, so a trick question cannot change the list.

</details>

<details>
<summary><b>What would come next?</b></summary>

- Stream the answer word by word.
- Check answers automatically against the search results, and grade a larger set of real questions.
- Trace each question: tool calls, tokens, time and cost.
- Search by photo.

</details>

## Project layout

```text
server/   Fastify API, search, chat agent, command-line tools
web/      React page
e2e/      Browser tests and the screenshot script
data/     Sample inventory
docs/     Images for this page
```
