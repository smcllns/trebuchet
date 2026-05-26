import { assertEquals } from "std/assert";
import { createHandler } from "../src/server.ts";
import { formatSseEvent } from "../src/events.ts";

const validRequest = {
  title: "Decision: what is the right local server approach for this prototype?",
  source: { agent_name: "Codex", cwd: "/tmp/trebuchet" },
  context: "We need a local server approach for the prototype.",
  options: [
    { id: "A", label: "Single Deno server" },
    { id: "B", label: "Static UI plus JSON files" },
  ],
  recommendation: { option_id: "A", reason: "Fewest moving parts." },
};

async function json(response: Response): Promise<Record<string, unknown>> {
  return await response.json();
}

Deno.test("rejects unauthenticated API requests", async () => {
  const dir = await Deno.makeTempDir();
  const handler = createHandler({ stateDir: dir, secret: "secret" });

  const response = await handler(
    new Request("http://localhost/api/requests", {
      method: "POST",
      body: JSON.stringify(validRequest),
    }),
  );

  assertEquals(response.status, 401);
});

Deno.test("creates and lists authenticated requests", async () => {
  const dir = await Deno.makeTempDir();
  const handler = createHandler({ stateDir: dir, secret: "secret" });

  const create = await handler(
    new Request("http://localhost/api/requests", {
      method: "POST",
      headers: { authorization: "Bearer secret" },
      body: JSON.stringify(validRequest),
    }),
  );
  const body = await json(create);
  const list = await handler(
    new Request("http://localhost/api/requests", {
      headers: { authorization: "Bearer secret" },
    }),
  );
  const listBody = await json(list);

  assertEquals(create.status, 201);
  assertEquals(String(body.request_id).startsWith("req_"), true);
  assertEquals((listBody.requests as unknown[]).length, 1);
});

Deno.test("answers and cancels requests", async () => {
  const dir = await Deno.makeTempDir();
  const handler = createHandler({ stateDir: dir, secret: "secret" });
  const created = await json(
    await handler(
      new Request("http://localhost/api/requests", {
        method: "POST",
        headers: { authorization: "Bearer secret" },
        body: JSON.stringify(validRequest),
      }),
    ),
  );

  const answer = await handler(
    new Request(`http://localhost/api/requests/${created.request_id}/answer`, {
      method: "POST",
      headers: { authorization: "Bearer secret" },
      body: JSON.stringify({
        status: "answered",
        choice: "A",
        comment: "",
        source: "ipad",
      }),
    }),
  );
  const answerBody = await json(answer);

  assertEquals(answer.status, 200);
  assertEquals(answerBody.status, "answered");

  const created2 = await json(
    await handler(
      new Request("http://localhost/api/requests", {
        method: "POST",
        headers: { authorization: "Bearer secret" },
        body: JSON.stringify(validRequest),
      }),
    ),
  );
  const cancel = await handler(
    new Request(`http://localhost/api/requests/${created2.request_id}`, {
      method: "DELETE",
      headers: { authorization: "Bearer secret" },
    }),
  );

  assertEquals(cancel.status, 204);
});

Deno.test("formats named SSE events", () => {
  const event = formatSseEvent("request_created", { request_id: "req_1" });

  assertEquals(event, 'event: request_created\ndata: {"request_id":"req_1"}\n\n');
});
