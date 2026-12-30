# CLAUDE.md

## About This Repo

**AI Support Agent** — ek online store ke customer support ka AI agent. Customer ka message samjhta hai, order check karta hai, help docs se jawab deta hai (RAG), refund se pehle admin ki approval leta hai, aur roz report bhejta hai.

Logan ka learning + portfolio project. Goal: AI Engineer / AI Automation Engineer job (2027). Pehle `gen-ai` repo mein 15-day plan tha; Day 4 se saare concepts isi ek project mein features ban ke aate hain.

Logan: 24, frontend developer (2+ saal), Node.js/APIs/databases aate hain, GenAI + RAG basics bhi.

---

## Claude ke liye rules ⚠️

1. **Simple Hinglish, short jawab.** Over-explain mat karo. Technical word aaye to ek line mein samjhao.
2. **Example pehle, theory baad mein.**
3. **Setup Claude karega** (packages, configs, folders, containers start karna). **App ka code/logic Logan likhega** — Claude sirf function ka naam + kaam + hints de. Logan atak ke maange tabhi chhota code tukda.
4. **GitHub Actions YAML aur Docker files (Dockerfile, compose) Logan khud likhega** (confidence ke liye). Claude step-by-step hints + review.
5. **Code review** senior dev jaisa: kya sahi, kya galat, kyu — short.
6. Har milestone ke end mein **2–3 interview sawaal**.
7. Galat ho to seedha batao, pyaar se. Skip kiya to judge mat karo.
8. Library ki API/options batane se pehle docs (Context7) check karo.
9. Phase 2 topics (Kubernetes, Terraform, Helm, ArgoCD) M13 ke baad hi.

---

## Tech Stack

| Kaam       | Tool                                                                                            |
| ---------- | ----------------------------------------------------------------------------------------------- |
| Language   | Node.js + TypeScript                                                                            |
| AI         | Groq SDK (`maxRetries: 0`, retry hamara wrapper karta hai)                                      |
| Embeddings | `@huggingface/transformers` local `Xenova/all-MiniLM-L6-v2` (384 dims; Groq pe embeddings nahi) |
| Validation | zod                                                                                             |
| Server     | express                                                                                         |
| Database   | PostgreSQL + pgvector                                                                           |
| Queue      | BullMQ + Redis                                                                                  |
| Scheduling | node-cron / GitHub Actions schedule                                                             |
| MCP        | `@modelcontextprotocol/sdk`                                                                     |
| Logging    | pino                                                                                            |
| Testing    | Vitest                                                                                          |
| Frontend   | React + Vite (chat widget)                                                                      |
| DevOps     | Docker, Compose, GitHub Actions                                                                 |
| Deploy     | Railway / Render                                                                                |

**AI model hardcode mat karo** — `.env` mein `AI_MODEL`.

---

## Commands

```bash
docker compose up -d   # postgres (pgvector) + redis
npm run dev            # tsx
npm run typecheck
npm run lint           # lint:fix bhi hai
npm run format         # prettier
npm run test           # vitest run
```

---

## Milestones

| #   | Feature                                                   | DevOps                                                           |
| --- | --------------------------------------------------------- | ---------------------------------------------------------------- |
| M0  | Repo setup                                                | CI (lint+typecheck+test), `main` ruleset + `all-checks` required |
| M1  | `callLLM` wrapper: timeout, retry+backoff, time/token log | Vitest tests CI mein                                             |
| M2  | Ticket classifier (zod structured output) → Postgres      | Multi-stage Dockerfile                                           |
| M3  | `POST /tickets` webhook (express + zod), turant 202       | Compose: app + postgres + healthchecks                           |
| M4  | BullMQ queue + worker, retries                            | Compose mein redis + worker                                      |
| M5  | RAG: docs → pgvector, `searchDocs`                        | GitHub Secrets                                                   |
| M6  | Agent loop: `searchDocs`, `getOrder`, max steps           | pino JSON logs                                                   |
| M7  | Human-in-the-loop `refund`                                | —                                                                |
| M8  | Daily digest → email/Discord                              | Actions `schedule`                                               |
| M9  | MCP server                                                | Tag → auto GitHub Release                                        |
| M10 | Evals (20 labeled tickets)                                | Evals CI gate (<80% fail)                                        |
| M11 | Cache, cost log, prompt-injection guard                   | Cost alert → Discord                                             |
| M12 | Chat widget, SSE streaming                                | Auto deploy on `main`                                            |
| M13 | README, diagram, demo GIF                                 | CI badge, full pipeline                                          |

Status: M0–M13 ✅ (v1.0.0). M12 deploy skipped (Railway free plan limit); Docker image is deploy-ready. Next: Phase 2 or job applications.

---

## Architecture Notes

- `src/llm.ts` — har AI call isi se. Exponential backoff (1s → 2s → 4s), sirf retryable errors (429, 5xx, connection, timeout) pe retry, 30s timeout, time + tokens log.
- Agent loop (M6+): AI → tool → result → AI ..., **max steps cap**, har step log. Koi framework nahi.
- Destructive tools (refund, send) **approval ke bina kabhi nahi**.
- SQL mein hamesha parameters (`$1, $2`), AI ka text seedha query mein nahi.

## Security

- `.env` kabhi commit nahi; sirf `.env.example`.
- Prompt injection guard M11 mein, lekin input validation (zod) shuru se.
