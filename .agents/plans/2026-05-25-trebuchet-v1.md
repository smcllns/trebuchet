# Trebuchet V1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development
> (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use
> checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a local Deno prototype where agents send JSON decisions to a desk iPad UI and
receive JSON answers from terminal or browser.

**Architecture:** One explicit `trebuchet serve` process hosts a static iPad UI plus JSON API/SSE
endpoints. `trebuchet ask < decision.json` posts a request, waits on a request SSE stream, and races
that with terminal input from `/dev/tty`. State is inspectable JSON under `~/.trebuchet/state`.

**Tech Stack:** Deno 2, TypeScript, Zod, browser HTML/CSS/JS, JSON files, SSE.

---

## Scope

- [x] Initialize project files and durable handoff.
- [x] Implement shared schemas and config.
- [x] Implement JSON request store and event hub.
- [x] Implement Deno HTTP server and static iPad UI.
- [x] Implement `trebuchet init`, `serve`, and `ask`.
- [x] Verify browser and CLI end to end locally.

## Files

- `deno.json`: tasks, imports, fmt/test config.
- `src/schema.ts`: Zod schemas and shared types.
- `src/config.ts`: `~/.trebuchet` config/state path resolution.
- `src/store.ts`: request persistence, atomic writes, event log.
- `src/events.ts`: in-process SSE fanout.
- `src/server.ts`: Deno HTTP server, auth, API, static UI.
- `src/cli.ts`: `init`, `serve`, `ask` commands.
- `src/ui/index.html`: iPad UI shell.
- `src/ui/styles.css`: Paper Command visual system.
- `src/ui/app.js`: browser state, SSE, answer actions.
- `tests/schema_test.ts`: request/response validation behavior.
- `tests/store_test.ts`: persistence and race behavior.
- `tests/server_test.ts`: API/SSE behavior.
- `docs/handoffs/trebuchet-v1.md`: current implementation context and runbook.

## Tasks

### Task 1: Project Baseline

- [x] Create Deno config and source/test skeleton.
- [x] Add a handoff note with current decisions and run commands.
- [x] Commit baseline docs/config.

### Task 2: Shared Schema

- [x] Write failing schema tests for valid request, invalid recommendation, invalid tradeoff tone,
      and response shapes.
- [x] Implement `src/schema.ts` with Zod.
- [x] Run schema tests green.
- [x] Commit schema slice.

### Task 3: Config And Store

- [x] Write failing store tests for server-generated IDs/thread IDs, atomic persistence, first-wins
      resolution, cancellation, and needs-more-info thread preservation.
- [x] Implement config helpers and JSON store.
- [x] Run store tests green.
- [x] Commit store slice.

### Task 4: Server API And SSE

- [x] Write failing server tests for auth rejection, request creation, answer resolution,
      cancellation, and SSE event payloads.
- [x] Implement HTTP routes and SSE fanout.
- [x] Run server tests green.
- [x] Commit server slice.

### Task 5: CLI

- [x] Implement `trebuchet init`, `trebuchet serve`, and `trebuchet ask`.
- [x] Verify `ask` reads stdin and writes only final JSON to stdout.
- [x] Verify terminal answer, needs-more-info, and Ctrl-C behavior.
- [x] Commit CLI slice.

### Task 6: iPad UI

- [x] Build Paper Command UI: context space, traffic-light tradeoff table, tiny queue, side
      response/thread panel.
- [x] Wire browser `EventSource`, reconnect resync, unlock cookie, and answer POSTs.
- [x] Verify layout in browser at desktop/iPad-ish viewport.
- [x] Commit UI slice.

### Task 7: End-To-End Verification

- [x] Run `deno fmt`, `deno test`, and any lint/typecheck task.
- [x] Run local server and exercise `trebuchet ask < decision.json`.
- [x] Answer once from browser and once from terminal.
- [x] Test needs-more-info thread behavior.
- [x] Test Ctrl-C cancellation.
- [x] Capture a product screenshot.
- [x] Update handoff with actual commands, gaps, and next steps.
- [x] Commit final prototype state.

## Unresolved Questions

None. Implementation should follow `docs/prd/2026-05-25-trebuchet-prototype-prd.md`.
