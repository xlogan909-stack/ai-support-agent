# AI Support Agent

[![CI](https://github.com/xlogan909-stack/ai-support-agent/actions/workflows/ci.yml/badge.svg)](https://github.com/xlogan909-stack/ai-support-agent/actions/workflows/ci.yml)
[![Evals](https://github.com/xlogan909-stack/ai-support-agent/actions/workflows/evals.yml/badge.svg)](https://github.com/xlogan909-stack/ai-support-agent/actions/workflows/evals.yml)

An AI customer-support agent for an online store. It reads the customer's message, checks the order, answers from the help docs (RAG), asks an admin before any refund, and sends a daily report to Discord.

No agent framework: the agent loop, retries, cache, cost tracking and guardrails are written by hand in TypeScript.

![Demo: chat widget streaming an answer, then the admin dashboard approving a refund](docs/demo.gif)

## Features

- **Agent loop with tools.** The model calls `getOrder`, `searchDocs` and `createRefundRequest` and sees the results, for up to 5 steps. Every step is logged.
- **RAG over help docs.** Markdown docs are embedded locally (`all-MiniLM-L6-v2`, 384 dims) into Postgres with pgvector and searched by similarity.
- **Human in the loop for refunds.** The agent can only create a _pending_ request. An admin approves or rejects it. A unique index allows one pending request per order, so repeated messages don't create duplicates.
- **Streaming chat (SSE).** `POST /chat` streams each agent step ("Checking your order…") and then the answer to a React widget.
- **Admin dashboard.** A token-protected page that shows the last 24h of AI cost and calls, pending refunds (approve or reject), the latest classified tickets, and a "send digest now" button.
- **Ticket pipeline.** `POST /tickets` replies `202` right away. A BullMQ worker classifies the ticket (category, priority, sentiment, summary; checked with zod) and stores it.
- **Reliable LLM wrapper.** 30s timeout, exponential backoff (1s → 2s → 4s) on retryable errors only (429, 5xx, timeout, connection), and time and token logs on every call.
- **Cost tracking and alerts.** Every call's tokens and $ cost are saved. An hourly job alerts on Discord if the last 24h cost is over a limit.
- **Cache.** Classifier answers are cached in Redis for 1 day. Evals and tests bypass the cache so they always test the real model.
- **Prompt-injection guard.** Known injection phrases (English and Hinglish) are blocked before they reach the model.
- **Daily digest.** Every day at 9:00 IST, ticket counts and pending refunds are posted to Discord.
- **MCP server.** `getOrder` and `searchDocs` are exposed over MCP (stdio), so Claude Code or Claude Desktop can use them.
- **Evals as a CI gate.** 20 labeled tickets (English, Hinglish, angry, mixed intent). A PR fails if classifier accuracy drops below 80%.

## Architecture

```mermaid
flowchart LR
    subgraph Browser
        W[React chat widget<br/>+ admin dashboard]
    end

    subgraph Server["Express server"]
        API["POST /chat (SSE)<br/>POST /tickets<br/>/refunds, /admin/*"]
        G[Injection guard]
        A[Agent loop<br/>max 5 steps]
        T[Tools:<br/>getOrder · searchDocs<br/>createRefundRequest]
        L[callLLM / chat<br/>timeout · retry · cost log · cache]
    end

    subgraph Worker["BullMQ worker"]
        C[Ticket classifier]
        CR[node-cron:<br/>daily digest · hourly cost alert]
    end

    W -- SSE --> API
    API --> G --> A
    A <--> L
    A --> T
    API -- queue --> R[(Redis)]
    R --> C
    C --> L
    L <--> GQ[Groq API]
    L <--> R
    T --> PG[(Postgres + pgvector<br/>orders · docs · tickets<br/>refund_requests · llm_calls)]
    C --> PG
    CR --> PG
    CR --> D[Discord webhook]
    MCP[MCP server<br/>stdio] --> PG
    CC[Claude Code /<br/>Claude Desktop] --> MCP
```

## Tech stack

| Area       | Tool                                                         |
| ---------- | ------------------------------------------------------------ |
| Language   | Node.js + TypeScript                                         |
| AI         | Groq SDK (model set by `AI_MODEL`, never hardcoded)          |
| Embeddings | `@huggingface/transformers`, local `Xenova/all-MiniLM-L6-v2` |
| Database   | PostgreSQL + pgvector                                        |
| Queue      | BullMQ + Redis                                               |
| Server     | Express, zod validation                                      |
| Frontend   | React + Vite                                                 |
| MCP        | `@modelcontextprotocol/sdk`                                  |
| Logging    | pino                                                         |
| Tests      | Vitest                                                       |
| DevOps     | Docker (multi-stage), Docker Compose, GitHub Actions         |

## Run it locally

You need Node.js 24, Docker, a [Groq API key](https://console.groq.com) and, if you want the digest and alerts, a Discord webhook URL.

```bash
git clone https://github.com/xlogan909-stack/ai-support-agent.git
cd ai-support-agent
npm install
cp .env.example .env        # fill in GROQ_API_KEY, AI_MODEL, ADMIN_TOKEN, ...

docker compose up -d        # postgres (schema loads on first start) + redis + app + worker

# sample orders and help-doc embeddings
docker compose exec -T postgres psql -U postgres -d support < src/db/seed.sql
npm run ingest

# chat widget + admin dashboard on http://localhost:5180
cd web && npm install && npm run dev
```

In production the Express server serves the built widget itself (`web/dist`), so the UI and the API share one URL.

### Environment variables

| Variable                                        | What it is                                            |
| ----------------------------------------------- | ----------------------------------------------------- |
| `GROQ_API_KEY`                                  | Groq API key                                          |
| `AI_MODEL`                                      | Groq model id                                         |
| `DATABASE_URL`, `REDIS_URL`                     | Postgres and Redis connection strings                 |
| `ADMIN_TOKEN`                                   | Token for `/refunds` and `/admin/*` (`x-admin-token`) |
| `DISCORD_WEBHOOK_URL`                           | Where the digest and cost alerts are posted           |
| `AI_PRICE_INPUT_PER_M`, `AI_PRICE_OUTPUT_PER_M` | Model price in USD per 1M tokens, used for cost logs  |
| `COST_ALERT_USD`                                | Alert when the last 24h AI cost is above this         |

## Scripts

| Command             | What it does                             |
| ------------------- | ---------------------------------------- |
| `npm run dev`       | API server with reload                   |
| `npm run worker`    | Ticket worker + cron jobs                |
| `npm run ingest`    | Embed `help-docs/*.md` into pgvector     |
| `npm run evals`     | Run the classifier on 20 labeled tickets |
| `npm run digest`    | Send the daily digest once               |
| `npm run mcp`       | Start the MCP server (stdio)             |
| `npm run test`      | Vitest unit tests                        |
| `npm run typecheck` | `tsc --noEmit`                           |
| `npm run lint`      | ESLint                                   |

## API

| Method | Path                   | Auth  | What it does                                    |
| ------ | ---------------------- | ----- | ----------------------------------------------- |
| POST   | `/chat`                | —     | Chat with the agent, streamed as SSE            |
| POST   | `/tickets`             | —     | Queue a ticket for classification (`202`)       |
| GET    | `/refunds`             | admin | Pending refund requests                         |
| POST   | `/refunds/:id/approve` | admin | Approve a pending refund                        |
| POST   | `/refunds/:id/reject`  | admin | Reject a pending refund                         |
| GET    | `/admin/stats`         | admin | 24h AI cost and calls, tickets, pending refunds |
| GET    | `/admin/tickets`       | admin | Latest classified tickets                       |
| POST   | `/admin/digest`        | admin | Send the daily digest now                       |
| GET    | `/health`              | —     | Health check                                    |

## CI/CD

- **CI** (`ci.yml`): lint, typecheck and tests on every push and PR to `main`. Required by the `main` ruleset.
- **Evals** (`evals.yml`): runs the classifier evals on every PR and fails under 80%. Also required.
- **Release** (`release.yml`): pushing a `v*` tag creates a GitHub Release with generated notes.
- **Daily digest** (`daily-digest.yml`): manual run. The schedule is off while the database is local-only. In local Docker, the worker sends the digest with node-cron.

The Docker image is multi-stage (web build, TypeScript build, slim runtime as a non-root user) and ready to deploy. The runtime uses `node:24-slim` instead of alpine because `onnxruntime-node`, used for embeddings, needs glibc.

## Security notes

- Refunds are never executed by the AI. It can only create a pending request, which a human decides.
- All SQL uses parameters (`$1, $2`). Model output is never put into a query string.
- Inputs are checked with zod, and the injection guard blocks known attack phrases. These sit on top of the approval step and the parameterized SQL, so security comes in layers.
- Admin routes need `ADMIN_TOKEN`, and they stay locked if the token is not set.
- `.env` is never committed. Only `.env.example` is in the repo.

## What I would add next

- Deploy (the image is ready). Then turn on the digest schedule in Actions.
- Dedupe cost alerts, so an alert is sent once instead of every hour while the cost stays high.
- Evals for the agent's answers (LLM-as-judge), not only the classifier.
- Honor the `retry-after` header on 429s instead of a fixed backoff.
