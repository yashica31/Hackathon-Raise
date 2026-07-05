# Private Knowledge Workspace — Frontend

A Next.js 16 frontend for the FastAPI backend in `main.py`. Upload documents,
chat with them, summarize, rewrite, and compare — all talking to your local
Gemma/Ollama + FAISS backend, nothing sent anywhere else.

## Stack

- Next.js 16 (App Router) + React 19
- Tailwind CSS (hand-built components, no CLI — see note below)
- lucide-react for icons
- framer-motion for the handful of intentional animations

## Setup

```bash
npm install
cp .env.local.example .env.local   # point at your backend if not on localhost:8000
npm run dev
```

Open http://localhost:3000.

## Wiring it to your backend

Your FastAPI app needs CORS enabled or the browser will silently block every
request from this frontend. A patched `main.py` is included alongside this
project with the three-line change needed:

1. `from fastapi.middleware.cors import CORSMiddleware`
2. A `CORS_ORIGINS` list (defaults to `http://localhost:3000`, override via the
   `PKW_CORS_ORIGINS` env var — comma-separated for multiple origins)
3. `app.add_middleware(CORSMiddleware, ...)` right after `app = FastAPI(...)`

Diff the provided `main.py` against your own to confirm nothing else changed.

Run your backend as usual:

```bash
uvicorn main:app --reload --port 8000
```

## What's implemented vs. the original hackathon mockup

Every screen here calls a real endpoint in `main.py` — nothing is a static
mock:

| Screen | Endpoint(s) |
|---|---|
| Landing page upload | `POST /upload` |
| Chat | `POST /chat` (optionally scoped via selected catalog cards → `doc_ids`) |
| Summarize | `POST /summarize` (concise/detailed, optional focus) |
| Rewrite | `POST /rewrite` (all six modes: rewrite, simplify, professional, bullets, grammar, translate) |
| Compare | `POST /compare` |
| Collections | `GET /collections` |
| Health dot (top right) | `GET /health`, polled every 15s |

Two things from the original mockup were intentionally **not** built because
the backend doesn't support them yet, and faking them would just be a
different kind of mock:
- **PDF/document preview pane** — `main.py` only returns extracted text, not
  a renderable preview of the original file.
- **Smart/AI-driven tagging** — `/collections` currently groups by file type
  only; the backend's own `note` field says real tagging is still on the
  roadmap (Phase 11 in the `main.py` docstring), and the UI surfaces that note
  as-is rather than hiding it.

## Design notes

The visual direction is a private study/archive rather than a generic SaaS
dashboard — it's a *local, personal* tool, so it leans into that instead of
looking like every other AI product. The one deliberate signature element is
the document list in the left rail: each upload renders as a library index
card with a small rotated file-type stamp and a perforated divider, rather
than a generic list row. Everything else (tabs, buttons, panels) stays quiet
on purpose so that one element reads as intentional rather than as decoration
everywhere.

Fonts: Fraunces (display/headings), Inter (UI), IBM Plex Mono (metadata,
scores, file stats) — loaded via `next/font/google`, so you'll need normal
internet access the first time you build.

## Note on shadcn/ui

The original design brief suggested shadcn/ui. Its CLI (`npx shadcn init`)
fetches component source from `ui.shadcn.com` at generation time, which
wasn't reachable from the sandbox this was built in — so the primitives in
`components/ui/` are hand-written Tailwind equivalents (Button, Card,
Textarea, Spinner, EmptyState) covering what this app actually uses. If you
want the real shadcn/ui components (Dialog, Command palette, etc.) for
further work, run the CLI yourself from a normal machine:

```bash
npx shadcn@latest init
```

## Known gaps for a real (non-hackathon) deployment

- No auth — anyone who can reach the API can upload/query/delete-adjacent
  operations. Fine for a local single-user tool, not for anything shared.
- No file size/type validation beyond what `main.py` already does
  server-side.
- No streaming for `/chat` — answers appear all at once when Gemma finishes,
  since `main.py`'s Ollama call uses `stream=False`.
