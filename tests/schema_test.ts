import { assertEquals, assertThrows } from "std/assert";
import { parseDecisionRequestInput, parseResponse } from "../src/schema.ts";

const validRequest = {
  title: "Decision: what is the right local server approach for this prototype?",
  source: {
    agent_name: "Codex",
    cwd: "/workspace/trebuchet",
    session_id: "session-1",
  },
  context:
    "The iPad needs to show pending agent decisions from this Mac while preserving the fast terminal path.",
  options: [
    {
      id: "A",
      label: "Single Deno server",
      description: "Fastest local loop.",
      tradeoffs: [
        { label: "Speed", tone: "green", text: "Fastest path to desk test" },
        { label: "Risk", tone: "amber", text: "Prototype-only LAN HTTP" },
      ],
    },
    { id: "B", label: "Static UI plus JSON files" },
  ],
  recommendation: {
    option_id: "A",
    reason: "It proves the loop with the fewest moving parts.",
  },
  comment_prompt: "Optional note or concern.",
};

Deno.test("accepts a valid decision request with source and tradeoffs", () => {
  const parsed = parseDecisionRequestInput(validRequest);

  assertEquals(parsed.title, validRequest.title);
  assertEquals(parsed.source.agent_name, "Codex");
  assertEquals(parsed.options[0].tradeoffs?.[0].tone, "green");
});

Deno.test("rejects a recommendation that does not match an option id", () => {
  assertThrows(
    () =>
      parseDecisionRequestInput({
        ...validRequest,
        recommendation: { option_id: "Z", reason: "No matching option." },
      }),
    Error,
    "recommendation.option_id",
  );
});

Deno.test("rejects invalid tradeoff tone", () => {
  assertThrows(
    () =>
      parseDecisionRequestInput({
        ...validRequest,
        options: [
          {
            id: "A",
            label: "Single Deno server",
            tradeoffs: [{ label: "Risk", tone: "blue", text: "Invalid tone" }],
          },
          { id: "B", label: "Static UI plus JSON files" },
        ],
      }),
    Error,
    "tone",
  );
});

Deno.test("accepts answered and needs_more_info response shapes", () => {
  const answered = parseResponse({
    request_id: "req_1",
    thread_id: "thr_1",
    status: "answered",
    choice: "A",
    comment: "",
    source: "ipad",
    resolved_at: "2026-05-25T21:42:00Z",
  });
  const needsMoreInfo = parseResponse({
    request_id: "req_1",
    thread_id: "thr_1",
    status: "needs_more_info",
    comment: "Need LAN failure detail.",
    source: "terminal",
    resolved_at: "2026-05-25T21:43:00Z",
  });

  assertEquals(answered.status, "answered");
  assertEquals(needsMoreInfo.status, "needs_more_info");
});
