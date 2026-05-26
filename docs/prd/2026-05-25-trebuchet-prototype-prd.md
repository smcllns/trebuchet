# Trebuchet Prototype PRD

## Problem

Sam works with multiple local agent sessions. When an agent needs a decision, the prompt appears in
the terminal where that session is running. That is easy to miss, hard to triage across sessions,
and awkward when the decision needs focused reading. Sam wants an iPad on his desk to act as a
standing decision surface for agent questions, while still allowing quick answers directly in
terminal.

## Desk Setup Context

Trebuchet is designed for a persistent iPad on the desk beside the main coding monitors. It should
feel like a lightweight command center for decisions across active agents, not a full-screen
replacement for the terminal or IDE. Personal desk photos should stay local and out of the public
repo.

## Accepted UI Direction

![Accepted Trebuchet UI direction: paper command decision brief](./trebuchet-accepted-ui-direction.png)

The accepted direction is a Paper Command decision brief: explicit decision-question title, generous
context space, options and tradeoffs in one traffic-light table, tiny queue orientation, and a side
response/thread panel. The UI should help Sam quickly understand the decision, not merely select
from choices.

## First iPad Feedback

The first real Mobile Safari test validated the core loop: Sam used the iPad to send a structured
`needs_more_info` response, and the blocked `trebuchet ask` process returned JSON to the agent
session. The main UX issue was the tradeoff table density. The `Notes` column made the table harder
to scan on the iPad, and long option details need a more deliberate place to live.

Next iteration direction: remove the `Notes` column from the default scan table. Keep the table for
option identity plus traffic-light tradeoffs. Add a per-option affordance inside the table that
expands details for that option, using the option `description` as the initial expanded body. This
keeps the default view fast while still allowing Sam to inspect richer rationale without leaving the
decision surface.

## Hero User Journey

Sam is working across several agent sessions on the main monitors. One agent reaches a real decision
point and runs `trebuchet ask` with a structured JSON request. The terminal shows the same options
and waits, while the iPad immediately shows the request as the active decision card. If the answer
is obvious, Sam can respond in the terminal without breaking flow. If the decision needs a calmer
read, he looks to the iPad, reviews the context/options/recommendation, taps a choice or "need more
info", and optionally leaves a comment. Trebuchet resolves the single pending request, returns JSON
to the waiting terminal session, marks the iPad card answered, and advances the next queued
decision.

## Jobs To Be Done

- When an agent needs Sam's judgment, give it a deliberate decision channel instead of burying the
  question in terminal scrollback.
- When several agents need input, collect their requests into one visible queue so Sam can triage
  them from the desk iPad.
- When a decision is easy, let Sam answer from the terminal without forcing a reach to the iPad.
- When a decision needs more thought, present it on the iPad with enough context, options, and
  recommendation to decide in one pass.
- When the available information is insufficient, let Sam return a structured "need more info"
  response instead of making a fake choice.

## User Stories

- As Sam, I want agent decisions to appear on the iPad beside my workstation, so I can notice and
  answer them without hunting through terminal panes.
- As Sam, I want the same request to be answerable from terminal or iPad, so quick questions stay
  quick and harder questions get a better reading surface.
- As Sam, I want pending decisions queued on the iPad, so I can see whether other agents are waiting
  on me.
- As an agent, I want to receive a JSON response from `trebuchet ask`, so I can continue
  automatically without parsing human prose.
- As an agent, I want "need more info" to be a structured response, so I know to gather sharper
  context and ask again.

## Prototype Goal

Build a local Trebuchet prototype where an agent can send a structured decision request, have it
appear in an iPad queue, and receive Sam's response back in the waiting terminal session as JSON.
Sam can answer from either the terminal or the iPad; the first valid response resolves the request.
This proves the transport/runtime loop before Trebuchet generalizes to richer interaction types.

## Primary Use Case

An agent reaches a point where it needs Sam to choose between 2-4 options. The agent sends a concise
decision packet with context, options, and a recommendation. Trebuchet queues the request, displays
it on the iPad, mirrors the options in the terminal, then blocks until Sam answers from either
surface.

## Architecture

```mermaid
flowchart LR
  Agent["Agent session"]
  CLI["trebuchet ask\nblocks for answer"]
  Server["Local MacBook\nDeno Trebuchet server"]
  Store["JSON state files\nrequests + events"]
  IPad["iPad decision route\nactive card + queue"]

  Agent --> CLI
  CLI -- "POST /api/requests" --> Server
  CLI -- "POST answer or DELETE cancel" --> Server
  Server <-->|"atomic JSON read/write"| Store
  Server -- "SSE queue updates" --> IPad
  IPad -- "POST /api/requests/:id/answer" --> Server
  Server -- "SSE wait result" --> CLI
  CLI --> Agent
```

## North Star: Flexible iPad Interaction Surface

Trebuchet should not become only a "decision card" app. The V1 decision flow is a tracer bullet for
a broader product: agents can send Sam a purpose-built web interaction on the iPad, and Sam can send
back structured feedback in the shape that interaction requested.

The local runtime should stay generic: queue requests, render web content, capture responses,
persist state, and return a response to the waiting agent. The specialized intelligence should live
in request-authoring and response-interpretation skills that know how to produce useful interaction
types.

Examples of future interaction types:

- Product strategy decision: curate context, options, tradeoffs, and a recommendation; expect a
  choice, optional comment, or open feedback asking for a sharper framing.
- Diagram or architecture review: render a deep-module diagram, alternatives, and supporting data;
  expect text feedback, a selected diagram option, or a sketch/markup from Apple Pencil.
- UX direction exploration: show several visual directions, let Sam pick a preferred direction, then
  iterate with the next set of options based on that choice.
- Wireframe input: present constraints and example layouts; let Sam sketch a wireframe or annotate a
  screenshot, then return the drawing as a raster image or vector path with optional text.

This means "decision request" is one message type, not the system ontology. The product ontology is
closer to "agent-authored interaction request" and "Sam-authored response payload."

## Deep Module Architecture

Trebuchet should be designed as deep modules with narrow, well-defined interfaces. The transport and
state machinery should know very little about decision tables, diagrams, sketches, or UX galleries.
Those concerns belong in interaction packages and skills.

```mermaid
flowchart LR
  Agent["Agent session"]
  Skill["Interaction skill\n(decision, diagram, UX, wireframe)"]
  Envelope["Trebuchet request envelope\nsource, thread, type, payload"]
  Runtime["Trebuchet runtime\nqueue, auth, persistence, SSE"]
  Renderer["iPad renderer\nweb content + input components"]
  Response["Response payload\nchoice, text, image, svg, audio"]

  Agent --> Skill
  Skill --> Envelope
  Envelope --> Runtime
  Runtime --> Renderer
  Renderer --> Response
  Response --> Runtime
  Runtime --> Agent
```

Module boundaries:

- Agent integration: `trebuchet ask < request.json>` remains the narrow blocking interface for local
  agents. It should return exactly one JSON response.
- Request envelope: source identity, thread identity, interaction type, and payload. The runtime
  should validate the envelope and delegate payload validation/rendering by type.
- Interaction skills/packages: deep modules that turn a task into an effective interaction. They own
  the domain-specific structure, such as decision tradeoffs, diagram options, UX galleries, or
  wireframe prompts.
- Runtime: auth, queueing, first-wins resolution, state persistence, SSE updates, cancellation, and
  request lifecycle. It should not accumulate product-specific presentation logic.
- iPad renderer: a small set of reusable web components for reading, selecting, sketching,
  annotating, recording, and commenting. It renders the requested interaction rather than assuming
  every request is a 2-4 option decision.
- Response capture: returns the response shape requested by the interaction, including choice,
  comment, open feedback, raster image, SVG/path data, or audio recording.

Near-term implication: keep V1 simple, but avoid naming code and schemas as if all Trebuchet
requests are permanently decisions. The next few iterations can still improve the decision UI, but
they should move toward an envelope + interaction payload boundary rather than deeper decision-only
coupling.

## High-Level Roadmap

Trebuchet should move toward the north star in fairly meaty chapters. Each chapter should produce a
working product increment, then tighten the technical approach before the next expansion: simplify
or consolidate types, resolve brittle architecture questions, improve UX, and improve tests.

### Chapter 1: Tracer Bullet

Status: complete.

Prove the end-to-end loop with one useful interaction type. Agents can run
`trebuchet ask < decision.json`, the iPad receives the request, Sam can answer or request more info,
and the waiting CLI receives one JSON response.

What this established:

- local Deno server, JSON store, and SSE loop
- iPad unlock and live queue
- dual terminal/iPad response path
- `needs_more_info` as a structured response
- initial docs, tests, handoff, and Claude Code usage instructions

### Chapter 2: Make The Decision Loop Good

Turn the tracer-bullet decision card into a genuinely useful iPad decision surface.

Focus:

- remove table density issues, starting with the `Notes` column
- add expandable option details
- improve context hierarchy and side-panel response flow
- make `needs_more_info` feel like an intentional thread state
- refine the decision request format from real usage

Architecture work: keep the runtime simple while identifying which code belongs to the decision
interaction versus the generic request lifecycle.

### Chapter 3: Introduce The Interaction Envelope

Split the protocol into a stable runtime envelope plus interaction-specific payloads.

Target shape:

- envelope: source, thread, interaction type, lifecycle metadata
- payload: decision-specific, diagram-specific, UX-specific, or sketch-specific content
- response: the shape requested by that interaction

Architecture work: migrate without breaking the Chapter 2 decision flow. The goal is not abstraction
for its own sake; the goal is to stop the runtime from assuming every request is a decision.

### Chapter 4: Add A Second Non-Decision Interaction

Add one real second interaction type before designing a plugin system.

Recommended first candidate: architecture/deep-module review. It can render a diagram, module notes,
interface boundaries, and focused review prompts, then accept open text feedback or a selected
diagram option.

Architecture work: prove the envelope by serving two different interaction shapes through the same
queue, auth, persistence, SSE, and response lifecycle.

### Chapter 5: Add Rich Response Attachments

Add the first non-text response modality.

Recommended first candidate: iPad sketch or markup capture. Sam can sketch a wireframe, annotate a
diagram, or mark up a screenshot, and Trebuchet returns a raster image or vector/path payload with
an optional comment.

Architecture work: decide attachment storage, response references, payload size limits, and whether
the first reliable format should be raster, vector, or both.

### Chapter 6: Build Interaction Skills

Formalize reusable skills/packages after at least two interaction types exist.

Candidate skills:

- product strategy decision
- architecture/deep-module review
- UX direction gallery
- wireframe/sketch request

Architecture work: decide whether skills are prompt/templates, local modules that generate request
JSON, or package-like bundles that include schema, renderer, and response interpretation.

### Chapter 7: Make It A Reliable Desk Appliance

Turn Trebuchet from a repo prototype into daily infrastructure.

Focus:

- Mac Mini or homebot-style always-on runtime
- stronger auth and secret rotation
- better install/config story
- history/debug view
- durable multi-agent queue polish
- safer follow-up routing back to agent sessions

Architecture work: keep the simple local-agent contract while making the runtime reliable enough to
leave running all day.

## V1 Product Decisions

- First decision shape: 2-4 options, recommendation, optional comment.
- V1 interaction type: decision. This is the first supported request type, not the final product
  model.
- Response model: dual-response blocking. Sam can answer in terminal or on iPad.
- Authoring model: agent provides a structured JSON request over stdin.
- Request identity: every request includes a `source` block so the iPad can show which
  agent/session/project is asking.
- Return contract: `trebuchet ask` prints JSON only.
- Non-choice response: "need more info" is first-class. It resolves the current `trebuchet ask` call
  so the agent can gather more context, but the iPad preserves the decision thread and can update
  the same decision page when the agent asks again with the same thread id.
- Runtime: local MacBook Deno server for prototype; Mac Mini/homebot-style service later.
- Persistence: local JSON files for pending/resolved requests plus an event log.
- iPad UI: a calm active-card interface. The queue is a tiny orientation element, roughly 5% of the
  UI: enough to show there are other pending decisions and which card is active, not enough to turn
  Trebuchet into an inbox. Queue order is creation time; Sam can select another pending request, but
  v1 has no reordering. Resolved requests leave the visible queue immediately and remain only in
  JSON history; a full history view can come later.
- Decision-card priority: maximize the information Sam needs to decide quickly: the decision
  question, scene-setting context, options, tradeoffs, recommendation rationale, and source
  identity. Do not over-emphasize the recommendation itself; the recommendation is useful, but the
  product quality comes from curating the decision context well.
- Primary decision layout direction: Paper Command. The main decision area should present options
  and tradeoffs in the same scan-friendly table. Each option row should include the option label
  plus tradeoff cells. Tradeoff cells use restrained traffic-light coloring: green for clear
  upside/low risk, amber for mixed/medium risk, red for meaningful downside/high risk. This table is
  more important than separate option cards.
- Table refinement from iPad testing: the default scan table should not include a long `Notes`
  column. Longer option explanation belongs behind a per-option details control that expands the row
  or an immediately adjacent detail area. The first implementation can use the existing
  `options[].description` field for this expanded detail content rather than adding schema
  complexity.
- Layout refinement: preserve generous space above the tradeoff table for context that sets the
  scene. The tradeoff table should be central, but not at the expense of understanding why the
  decision matters.
- Response layout: response controls live in a side panel rather than below the table. The side
  panel includes the comment field, "Need more info", send action, and a short thread of Sam's
  clarification asks / agent follow-ups for this decision.
- Security: shared secret required, never in the URL. CLI uses a header/config secret; iPad unlocks
  once and stores a local session. Local HTTP/LAN is acceptable for prototype but not
  production-grade transport security.
- Decision-card content is expected to evolve after the prototype is running. V1 should keep the
  protocol simple while making the UI easy to iterate.

## V1 Runtime Contracts

- Live updates use Server-Sent Events. The iPad loads current state with `GET /api/requests`, then
  subscribes to `GET /api/events`. WebSockets are out of scope for v1 because Trebuchet only needs
  server-to-iPad push; iPad answers use normal POST requests.
- The CLI also waits for resolution through a request-specific SSE stream while it listens for
  terminal input from `/dev/tty`. Because the CLI must send an Authorization header, it should
  consume SSE via fetch streaming rather than browser `EventSource`.
- The prototype server runs as an explicit `trebuchet serve` process. `trebuchet ask` fails loudly
  if the server is not reachable; it does not lazy-spawn the server.
- `trebuchet serve` binds to `0.0.0.0` for iPad reachability and defaults to port `8787`. On startup
  it prints a same-machine URL, an mDNS URL like `http://<mac-hostname>.local:8787`, and a LAN IP
  fallback URL.
- CLI config lives in `~/.trebuchet/config.json`, with environment variable overrides for
  `TREBUCHET_URL`, `TREBUCHET_SECRET`, and `TREBUCHET_HOME`.
- `trebuchet init` creates `~/.trebuchet/config.json` with a stable random shared secret and default
  URL. The secret is read from config, not regenerated on each server start. `trebuchet serve` and
  `trebuchet ask` fail loudly if config is missing. On startup, `trebuchet serve` prints the unlock
  secret from config for the prototype so Sam can type it into the iPad unlock form.
- CLI requests send the secret as `Authorization: Bearer <secret>`. The iPad first visit shows an
  unlock form where Sam types the secret; successful unlock sets a persistent local session cookie
  that stays valid until the shared secret changes. The secret never appears in the URL.
- State lives under `~/.trebuchet/state` by default. Each request is stored as
  `requests/<request_id>.json`; events append to `events.jsonl`. Request file writes use temp-file
  then rename semantics.
- Request IDs are generated by the server when it accepts `POST /api/requests`; clients do not
  provide authoritative IDs. Each request also belongs to a `thread_id`. If the submitted request
  does not include a `thread_id`, the server creates one. If an agent follows up after
  `needs_more_info`, it can include the prior `thread_id` so the iPad updates the existing decision
  thread.
- Request and response validation use a shared Zod schema module between CLI and server. Validation
  failures are explicit errors, not best-effort coercions.
- The prototype installs the Deno CLI with `deno install --global -A --name trebuchet ./src/cli.ts`.
  `trebuchet ask` needs direct `/dev/tty` access for terminal-side answering while stdin is reserved
  for JSON. No `deno compile` binary is required for v1.

## SSE Event Contracts

iPad queue stream: `GET /api/events`

```json
{ "type": "request_created", "request": { "...": "full request record" } }
```

```json
{
  "type": "request_resolved",
  "request_id": "req_20260525_001",
  "response": { "...": "response body" }
}
```

```json
{ "type": "request_cancelled", "request_id": "req_20260525_001" }
```

```json
{
  "type": "thread_updated",
  "thread_id": "thr_20260525_001",
  "request": { "...": "latest request record" }
}
```

CLI per-request wait stream: `GET /api/requests/:id/events`

```json
{ "type": "resolved", "response": { "...": "response body" } }
```

The iPad uses browser `EventSource`, which carries the session cookie set by the unlock flow. On SSE
reconnect, the iPad must re-fetch `GET /api/requests` before trusting further events, because missed
events are not replayed in v1.

## Terminal Answering UX

`trebuchet ask < decision.json` keeps stdout reserved for the final JSON response. All interactive
terminal prompts write to `/dev/tty` or stderr.

- To answer with an option, Sam types the option id and presses Enter, for example `A`.
- After a normal choice, Trebuchet prompts for one optional single-line comment. Pressing Enter
  skips the comment.
- To answer "need more info", Sam types `?` and presses Enter. Trebuchet then requires a single-line
  comment describing what information is missing.
- Ctrl-C cancels the request. The CLI sends `DELETE /api/requests/:id`, the iPad card disappears,
  and the CLI exits non-zero.
- There is no default timeout in v1. Blocking forever is acceptable because the command represents
  an agent intentionally waiting for Sam. A future `--timeout` can be added if real use shows it is
  needed.
- The only visible signal that work is parked is the terminal wait state plus the iPad queue card.
  That is acceptable for v1, but the prototype should make pending cards visually obvious.

## Race And Resolution Semantics

- First valid response wins, whether it comes from terminal or iPad.
- The server records the winning response, emits a resolution event, and rejects later answer
  attempts for that request.
- If the iPad wins while the terminal is open, the CLI prints the iPad's JSON response to stdout and
  exits successfully.
- If the terminal wins while the iPad card is open, the iPad receives the resolution event, removes
  the card from the visible queue, and advances to the next pending request.
- If a losing surface submits after resolution, the server returns an already-resolved response that
  includes the winning source and response body. The UI should treat that as a resolved request, not
  as a fatal error.
- A `needs_more_info` response resolves the current blocking CLI call but does not erase the
  decision context from the iPad. The active page may remain in a "waiting for agent follow-up"
  state for that thread. It is not counted as an actionable pending decision until a follow-up
  request arrives.

## iPad Interaction Details

- The active card displays the request `source` so Sam can see which agent, working directory, and
  session is asking.
- Decision titles should be explicit questions. Prefer
  `Decision: what is the right local server approach for this prototype?` over vague titles like
  `Pick the local server approach`.
- Selecting another pending request from the queue promotes that request into the active card view.
  The previously active request remains pending in creation-time order.
- When the active card resolves or is cancelled, the oldest remaining pending request becomes
  active. This same rule applies even when Sam had manually selected a different pending request.
- Queue waiting-time urgency is out of scope for v1. Simple ordering is enough.
- Options and tradeoffs should be shown together in one table whenever tradeoff data is present.
  Avoid separating options from their tradeoffs into different sections unless the request lacks
  tradeoff structure.
- Each option row should expose a details control so Sam can reveal richer rationale for that option
  on demand. Expanded details should not disrupt the tiny queue or side response panel.
- Normal option responses allow but do not require a comment.
- "Need more info" appears in the side response panel and requires a comment. Submitting it appends
  Sam's comment to the decision thread, returns a `needs_more_info` JSON response to the waiting
  agent, and leaves the thread available for an agent follow-up using the same `thread_id`.
- `comment_prompt`, when present, is shown above the comment field on both terminal and iPad
  surfaces as a per-request hint.
- Answered and cancelled requests disappear from the visible queue immediately. They remain
  inspectable in JSON history only. `needs_more_info` preserves the thread context separately so Sam
  can see what he asked for if the agent follows up.
- When there are no pending requests, the iPad shows a quiet empty state that communicates Trebuchet
  is connected and waiting.

## Draft Request Format

This is the V1 decision interaction format. A later generalized request envelope should preserve the
same blocking CLI behavior while separating common request metadata from interaction-specific
payload.

Primary CLI shape:

```bash
trebuchet ask < decision.json
```

`trebuchet ask` reads the JSON request from stdin, creates the queued request, then opens `/dev/tty`
for terminal-side answering while the iPad can also answer. This keeps stdin reserved for structured
input and still supports the dual-response loop.

```json
{
  "title": "Decision: what is the right local server approach for this prototype?",
  "thread_id": "optional-existing-thread-id-for-follow-up",
  "source": {
    "agent_name": "Codex",
    "cwd": "/workspace/trebuchet",
    "session_id": "optional-agent-session-id"
  },
  "context": "The iPad needs to show pending agent decisions from this Mac while preserving the fast terminal path. We need a local server approach that is easy to run today and does not block a later move to the Mac Mini.",
  "options": [
    {
      "id": "A",
      "label": "Single Deno server in this repo",
      "description": "Fastest local loop; simple to run; eventual Mini migration still possible.",
      "tradeoffs": [
        {
          "label": "Speed",
          "tone": "green",
          "text": "Fastest path to a working desk test"
        },
        {
          "label": "Risk",
          "tone": "amber",
          "text": "Plain LAN HTTP is prototype-only"
        },
        {
          "label": "Future fit",
          "tone": "green",
          "text": "Can move to Mac Mini later"
        }
      ]
    },
    {
      "id": "B",
      "label": "Static UI plus local JSON files"
    },
    {
      "id": "C",
      "label": "Cloud-hosted queue"
    }
  ],
  "recommendation": {
    "option_id": "A",
    "reason": "It proves the loop with the fewest moving parts."
  },
  "comment_prompt": "Optional note or concern."
}
```

Malformed JSON or schema-invalid requests should fail loudly. Trebuchet should not try to infer
missing structure from vague prose.

Schema rules:

- `title`, `source`, `context`, `options`, and `recommendation` are required.
- `thread_id` is optional on input. The server generates one when omitted and echoes it in
  request/response records.
- `source.agent_name` and `source.cwd` are required; `source.session_id` is optional.
- `options` must contain 2-4 items.
- Option `id` and `label` are required; option `description` is optional.
- Option `tradeoffs` are optional. When present, each tradeoff has `label`, `tone`, and `text`.
- Tradeoff `tone` must be one of `green`, `amber`, or `red`.
- Option ids must be unique.
- `recommendation.option_id` must match one of the option ids.
- `comment_prompt` is optional.

## Draft Response Formats

Answered:

```json
{
  "request_id": "req_20260525_001",
  "thread_id": "thr_20260525_001",
  "status": "answered",
  "choice": "A",
  "comment": "This seems fine.",
  "source": "ipad",
  "resolved_at": "2026-05-25T21:42:00Z"
}
```

Needs more info:

```json
{
  "request_id": "req_20260525_001",
  "thread_id": "thr_20260525_001",
  "status": "needs_more_info",
  "comment": "I need to understand the failure mode.",
  "source": "terminal",
  "resolved_at": "2026-05-25T21:42:00Z"
}
```

## Success Criteria

- `trebuchet init` creates local config, `trebuchet serve` starts a Deno server on port `8787`, and
  `trebuchet ask` fails clearly when the server/config is missing.
- An agent can run `trebuchet ask`, pass a JSON decision request, and block for an answer.
- The iPad can reach the MacBook server through the printed mDNS or LAN URL.
- The iPad route shows pending requests through SSE updates without refresh, displays request source
  identity, and keeps a small queue visible.
- If the iPad SSE connection reconnects, the UI re-fetches current pending requests before showing
  state.
- Empty queue state clearly shows Trebuchet is connected and waiting.
- Sam can answer from the iPad and the terminal command returns JSON.
- Sam can answer from the terminal and the iPad marks the request resolved.
- Sam can ask for more context from the iPad side panel, the waiting agent receives
  `needs_more_info` JSON with `thread_id`, and a follow-up request can update the same decision
  thread.
- If two surfaces answer, only the first valid response resolves the request.
- Ctrl-C in the waiting CLI cancels the request and removes it from the iPad.
- Restarting the server does not lose pending requests.
- Unauthorized access is rejected without exposing secrets in URLs.

## Out of Scope For V1

- Automatic detection of arbitrary terminal questions.
- Injecting answers back into live terminal panes.
- Full chat/thread UI.
- Generalized interaction package registry.
- Apple Pencil sketch capture.
- Raster image, SVG/path, or audio response payloads.
- WebSocket transport.
- Default request timeouts.
- Multi-machine Mac Mini runtime.
- Launchd/service installation.
- Cloud hosting.
- Production-grade auth, HTTPS, or audit controls.
- SQLite or database-backed persistence.

## Open Questions Before Implementation Plan

None.
