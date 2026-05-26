# Trebuchet Chapter 2 UX Iteration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development
> (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use
> checkbox (`- [ ]`) syntax for tracking.

**Goal:** Execute Chapter 2 of the PRD roadmap: make the decision loop good while preserving
Trebuchet's north-star architecture as a flexible agent-to-iPad interaction surface.

**Architecture:** Keep the existing Deno server, JSON schema, and browser UI. The decision card is
the first interaction type, not the whole product model; avoid changes that make the runtime more
decision-specific than it already is.

**Tech Stack:** Deno 2, TypeScript, Zod, static HTML/CSS/JS, Server-Sent Events.

---

## Scope

- [x] Capture first iPad feedback in the PRD.
- [x] Add Claude Code CLI usage instructions.
- [x] Add north-star deep-module architecture guidance to the PRD.
- [ ] Remove the default `Notes` column from the tradeoff table.
- [ ] Add per-option expandable details using `options[].description`.
- [ ] Verify the updated UI in desktop browser and on the iPad-sized viewport.
- [ ] Run Deno verification and update handoff.

## Files

- `docs/prd/2026-05-25-trebuchet-prototype-prd.md`: living product requirements.
- `docs/usage/claude-code-cli.md`: instructions for Claude Code and other CLI agents.
- `docs/handoffs/trebuchet-v1.md`: current state and next-step notes.
- `fixtures/local-server-decision.json`: fixture should include meaningful option descriptions.
- `src/ui/app.js`: table rendering, details expansion behavior.
- `src/ui/styles.css`: compact table and expanded detail styling.
- `tests/schema_test.ts`: only change if the request format changes.

## Tasks

### Task 1: Document Current Feedback

- [x] Record the iPad `needs_more_info` result and table-density feedback.
- [x] State the next product direction: compact tradeoff table plus expandable option details.
- [x] Write Claude Code CLI usage instructions.
- [x] Record the broader north star: generic request/response runtime plus deep interaction
      skills/packages.

### Task 2: Compact Tradeoff Table

- [ ] Remove `Notes` from the default table header/body rendering.
- [ ] Keep option label, recommendation marker, and traffic-light tradeoff cells visible.
- [ ] Preserve option selection by tapping the option identity cell/button.
- [ ] Verify no table text overflows at iPad viewport width.

### Task 3: Expandable Option Details

- [ ] Add a per-option details button inside each option row.
- [ ] Use `options[].description` as the expanded content for v1.
- [ ] Support one expanded option at a time unless multiple-open proves simpler.
- [ ] Make expanded content readable on iPad without pushing the response panel off-screen.

### Task 4: Verification

- [ ] Run `deno fmt --check`.
- [ ] Run `deno lint`.
- [ ] Run `deno test --allow-read --allow-write --allow-env --allow-net`.
- [ ] Start the server and send `trebuchet ask < fixtures/local-server-decision.json`.
- [ ] Verify desktop browser response and `needs_more_info` paths.
- [ ] Verify the iPad view with Sam or Web Inspector evidence.
- [ ] Update `docs/handoffs/trebuchet-v1.md`.
- [ ] Commit the UX iteration.

## Unresolved Questions

- Should expanded option details open inline under the row, or in the side panel below the response
  controls? Default assumption: inline under the row because Sam asked for a button in the table
  that expands details.
- When should we introduce an explicit `type` + `payload` envelope in the schema? Default
  assumption: not before the current decision UI iteration unless implementation pressure makes the
  boundary cheap and obvious.
