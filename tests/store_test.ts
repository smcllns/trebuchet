import { assertEquals, assertRejects } from "std/assert";
import { RequestStore } from "../src/store.ts";
import type { DecisionRequestInput } from "../src/schema.ts";

function requestInput(overrides: Partial<DecisionRequestInput> = {}): DecisionRequestInput {
  return {
    title: "Decision: what is the right local server approach for this prototype?",
    source: { agent_name: "Codex", cwd: "/tmp/trebuchet" },
    context: "We need a local server approach for the prototype.",
    options: [
      { id: "A", label: "Single Deno server" },
      { id: "B", label: "Static UI plus JSON files" },
    ],
    recommendation: { option_id: "A", reason: "Fewest moving parts." },
    ...overrides,
  };
}

Deno.test("creates request records with server ids and persists them", async () => {
  const dir = await Deno.makeTempDir();
  const store = new RequestStore(dir);

  const created = await store.createRequest(requestInput());
  const loaded = await store.getRequest(created.request_id);

  assertEquals(created.request_id.startsWith("req_"), true);
  assertEquals(created.thread_id.startsWith("thr_"), true);
  assertEquals(loaded?.title, created.title);
  assertEquals((await store.listPending()).length, 1);
});

Deno.test("first valid response wins", async () => {
  const dir = await Deno.makeTempDir();
  const store = new RequestStore(dir);
  const created = await store.createRequest(requestInput());

  const winner = await store.resolveRequest(created.request_id, {
    status: "answered",
    choice: "A",
    comment: "Ship it.",
    source: "ipad",
  });

  assertEquals(winner.status, "answered");
  await assertRejects(
    () =>
      store.resolveRequest(created.request_id, {
        status: "answered",
        choice: "B",
        comment: "",
        source: "terminal",
      }),
    Error,
    "already_resolved",
  );
});

Deno.test("needs_more_info preserves thread id and removes actionable pending request", async () => {
  const dir = await Deno.makeTempDir();
  const store = new RequestStore(dir);
  const created = await store.createRequest(requestInput());

  const response = await store.resolveRequest(created.request_id, {
    status: "needs_more_info",
    comment: "Need more LAN failure detail.",
    source: "ipad",
  });

  assertEquals(response.thread_id, created.thread_id);
  assertEquals((await store.listPending()).length, 0);

  const followUp = await store.createRequest(requestInput({ thread_id: created.thread_id }));
  assertEquals(followUp.thread_id, created.thread_id);
});

Deno.test("cancels pending requests", async () => {
  const dir = await Deno.makeTempDir();
  const store = new RequestStore(dir);
  const created = await store.createRequest(requestInput());

  await store.cancelRequest(created.request_id);

  assertEquals((await store.listPending()).length, 0);
  assertEquals((await store.getRequest(created.request_id))?.status, "cancelled");
});
