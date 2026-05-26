# Trebuchet V1 Handoff

## Current State

Trebuchet is a greenfield local prototype. The accepted PRD is
`docs/prd/2026-05-25-trebuchet-prototype-prd.md`.

## Product Direction

- Local MacBook Deno server first; Mac Mini later.
- Explicit `trebuchet init`, `trebuchet serve`, `trebuchet ask < decision.json`.
- JSON request/response protocol.
- iPad UI is Paper Command: explicit decision question, generous context, options/tradeoffs in one
  traffic-light table, tiny queue, side response/thread panel.
- `needs_more_info` returns JSON to the waiting agent and preserves a thread for follow-up.
- North star: Trebuchet is a flexible agent-to-iPad interaction surface, not only a decision-card
  app. The decision flow is the first interaction type.
- PRD now uses a chapter roadmap. Chapter 1, the tracer bullet, is complete. Chapter 2 is the active
  UX iteration: make the decision loop good before introducing a generalized envelope.
- Architecture preference: deep modules with narrow interfaces. Runtime should own queue/auth/state
  and return JSON; interaction skills/packages should own decision, diagram, UX-gallery, and
  wireframe-specific presentation/response shapes.
- First real iPad test succeeded: Sam sent `needs_more_info` from Mobile Safari and the blocked
  `trebuchet ask` returned structured JSON.
- Next UX iteration: remove the default `Notes` column and add per-option expandable details inside
  the decision table.

## Runbook

Install/run from the repo:

```bash
deno install --global -A --name trebuchet ./src/cli.ts
trebuchet init
trebuchet serve
trebuchet ask < fixtures/local-server-decision.json
```

Development run without install:

```bash
TREBUCHET_HOME="$PWD/.trebuchet-e2e" deno run -A src/cli.ts init
TREBUCHET_HOME="$PWD/.trebuchet-e2e" deno run -A src/cli.ts serve
TREBUCHET_HOME="$PWD/.trebuchet-e2e" deno run -A src/cli.ts ask < fixtures/local-server-decision.json
```

Verification completed:

- `deno fmt`
- `deno lint`
- `deno test --allow-read --allow-write --allow-env --allow-net`
- Browser E2E with `agent-browser`:
  - Opened `http://localhost:8787`
  - Unlocked with the printed secret
  - Viewed the Paper Command UI
  - Answered option A from the browser and confirmed `trebuchet ask` returned JSON
  - Answered option B from terminal and confirmed JSON
  - Sent `needs_more_info` from terminal and confirmed JSON
  - Sent Ctrl-C and confirmed the request disappeared from the browser

Product screenshot:

- Keep local screenshots for verification, but do not commit screenshots that expose local paths or
  private desk context.

Agent usage docs:

- `docs/usage/claude-code-cli.md`

Known prototype notes:

- `trebuchet serve` prints a generic mDNS placeholder. For iPad use, Sam can use the MacBook
  hostname/LAN IP with port `8787`.
- `trebuchet ask` uses `deno run -A` / installed `-A` because `/dev/tty` access is required while
  stdin is reserved for JSON.
- `needs_more_info` returns the thread id, but the richer follow-up/update path is still light
  prototype behavior rather than a full chat system.
- Mobile Safari Web Inspector can be attached manually from Safari's Develop menu. Codex can work
  from screenshots, console/network output, and local browser automation, but it cannot directly
  drive the iPad Inspector UI from this session.
