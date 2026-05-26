# Claude Code CLI Usage

This document explains how Claude Code, Codex, or any local CLI agent should use the current V1
Trebuchet CLI when it needs Sam to make a decision.

Trebuchet's north star is broader than decisions: it is a local iPad interaction surface for agent
sessions. V1 supports the decision interaction type first. Future interaction types may render
diagrams, UX options, or sketch/annotation surfaces and may return images, paths, audio, or other
payloads.

## When To Use Trebuchet

Use `trebuchet ask` when the agent is blocked on a real product, architecture, UX, or execution
choice and can present 2-4 concrete options.

Do not use Trebuchet for routine status updates, vague check-ins, or questions the agent can answer
by inspecting the repo. Trebuchet should feel like a decision brief, not another notification
stream.

## Agent Contract

1. Build a valid decision JSON object.
2. Run `trebuchet ask < decision.json`.
3. Wait for the command to exit.
4. Parse stdout as JSON.
5. Continue according to the returned `status`.

`trebuchet ask` prints only the final response JSON to stdout. Interactive terminal prompts use
`/dev/tty`, so stdout is safe for machine parsing.

## Request Shape

Required fields:

- `title`: explicit decision question. Prefer `Decision: what should we do about X?`.
- `source.agent_name`: agent name, for example `Claude Code`.
- `source.cwd`: absolute working directory.
- `context`: scene-setting information Sam needs before deciding.
- `options`: 2-4 concrete options with stable ids.
- `recommendation.option_id`: one of the option ids.
- `recommendation.reason`: concise reasoning for the recommendation.

Recommended fields:

- `source.session_id`: session id when the agent has one.
- `options[].description`: richer per-option detail. The iPad can show this behind an expand
  control.
- `options[].tradeoffs`: scan-friendly traffic-light tradeoffs.
- `comment_prompt`: short hint for the response note.
- `thread_id`: include the prior response `thread_id` when following up after `needs_more_info`.

## Example

```json
{
  "title": "Decision: what is the right local server approach for this prototype?",
  "source": {
    "agent_name": "Claude Code",
    "cwd": "/workspace/trebuchet",
    "session_id": "claude-code-local-1"
  },
  "context": "We need the iPad to show pending decisions from local agents while preserving a fast terminal-answer path.",
  "options": [
    {
      "id": "A",
      "label": "Single Deno server",
      "description": "One local Deno process serves the UI, accepts agent requests, stores JSON state, and streams updates to the iPad.",
      "tradeoffs": [
        { "label": "Speed", "tone": "green", "text": "Fastest working loop" },
        { "label": "Risk", "tone": "amber", "text": "LAN HTTP is prototype-only" },
        { "label": "Future fit", "tone": "green", "text": "Can move to Mac Mini later" }
      ]
    },
    {
      "id": "B",
      "label": "Static UI plus files",
      "description": "Avoid a server at first and let local JSON files drive the UI.",
      "tradeoffs": [
        { "label": "Speed", "tone": "amber", "text": "Quick UI, awkward live updates" },
        { "label": "Risk", "tone": "red", "text": "Browser write path gets weird" },
        { "label": "Future fit", "tone": "red", "text": "Will need server soon" }
      ]
    }
  ],
  "recommendation": {
    "option_id": "A",
    "reason": "It proves the full loop with the fewest moving parts."
  },
  "comment_prompt": "Optional note or concern."
}
```

Run:

```bash
trebuchet ask < decision.json
```

For throwaway generated requests, write the JSON to a temp file rather than committing it to the
repo.

## Response Handling

Answered:

```json
{
  "request_id": "req_20260526_001",
  "thread_id": "thr_20260526_001",
  "status": "answered",
  "choice": "A",
  "comment": "Ship the Deno server path.",
  "source": "ipad",
  "resolved_at": "2026-05-26T02:38:31.908Z"
}
```

If `status` is `answered`, continue with `choice`. Treat `comment` as additional instruction.

Needs more info:

```json
{
  "request_id": "req_20260526_001",
  "thread_id": "thr_20260526_001",
  "status": "needs_more_info",
  "comment": "Please show the actual tradeoffs on iPad width.",
  "source": "ipad",
  "resolved_at": "2026-05-26T02:38:31.908Z"
}
```

If `status` is `needs_more_info`, do not choose an option. Gather the requested information, then
ask again with the same `thread_id` so Trebuchet can preserve the decision thread.

If `trebuchet ask` exits non-zero, treat the request as cancelled or failed. Surface the exact error
instead of guessing.

## Good Decision Packets

Good Trebuchet requests are compact but decision-complete:

- The title is the decision question.
- The context explains why the decision matters now.
- Options differ in real consequences, not wording.
- Tradeoffs are specific enough to scan.
- The recommendation is useful but not over-weighted.
- The agent is ready to proceed immediately after receiving JSON.
