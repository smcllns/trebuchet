import { initConfig, loadConfig } from "./config.ts";
import { startServer } from "./server.ts";
import { parseDecisionRequestInput, type RequestRecord } from "./schema.ts";

if (import.meta.main) {
  await main(Deno.args);
}

export async function main(args: string[]): Promise<void> {
  const command = args[0];
  try {
    if (command === "init") {
      const config = await initConfig();
      console.log(`Trebuchet config: ${config.home}/config.json`);
      console.log(`URL: ${config.url}`);
      console.log(`Secret: ${config.secret}`);
      return;
    }
    if (command === "serve") {
      const config = await loadConfig();
      const port = portFromUrl(config.url) ?? 8787;
      console.error(`Trebuchet serving on port ${port}`);
      console.error(`Same-machine: http://localhost:${port}`);
      console.error(`mDNS: http://<your-mac-hostname>.local:${port}`);
      console.error("LAN: use your MacBook LAN IP with the same port");
      console.error(`Unlock secret: ${config.secret}`);
      await startServer({ stateDir: config.stateDir, secret: config.secret, port });
      return;
    }
    if (command === "ask") {
      const response = await ask();
      console.log(JSON.stringify(response));
      Deno.exit(0);
      return;
    }
    usage();
    Deno.exit(1);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    Deno.exit(1);
  }
}

async function ask(): Promise<unknown> {
  const config = await loadConfig();
  const input = parseDecisionRequestInput(JSON.parse(await readStdin()));
  const created = await postJson<RequestRecord>(`${config.url}/api/requests`, config.secret, input);
  let cancelled = false;

  Deno.addSignalListener("SIGINT", async () => {
    if (cancelled) return;
    cancelled = true;
    await fetch(`${config.url}/api/requests/${created.request_id}`, {
      method: "DELETE",
      headers: authHeaders(config.secret),
    }).catch(() => {});
    Deno.exit(130);
  });

  return await Promise.race([
    waitForBrowserAnswer(config.url, config.secret, created.request_id),
    answerFromTerminal(config.url, config.secret, created),
  ]);
}

async function waitForBrowserAnswer(
  url: string,
  secret: string,
  requestId: string,
): Promise<unknown> {
  const response = await fetch(`${url}/api/requests/${requestId}/events`, {
    headers: authHeaders(secret),
  });
  if (!response.ok || !response.body) {
    throw new Error(`wait_failed:${response.status}`);
  }
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  while (true) {
    const chunk = await reader.read();
    if (chunk.done) throw new Error("wait_stream_closed");
    buffer += chunk.value;
    const parts = buffer.split("\n\n");
    buffer = parts.pop() ?? "";
    for (const part of parts) {
      const event = parseSse(part);
      if (event.event === "resolved") {
        return (event.data as { response: unknown }).response;
      }
      if (event.event === "cancelled") {
        throw new Error("request_cancelled");
      }
    }
  }
}

async function answerFromTerminal(
  url: string,
  secret: string,
  request: RequestRecord,
): Promise<unknown> {
  const tty = await openTty();
  await tty.write(`\n${request.title}\n`);
  await tty.write(`${request.source.agent_name} · ${request.source.cwd}\n\n`);
  for (const option of request.options) {
    await tty.write(`${option.id}. ${option.label}\n`);
  }
  await tty.write("\nType option id, or ? for more info.\n> ");
  const answer = (await tty.readLine()).trim();
  if (!answer) return await answerFromTerminal(url, secret, request);

  if (answer === "?") {
    await tty.write("What information do you need?\n> ");
    const comment = (await tty.readLine()).trim();
    if (!comment) throw new Error("needs_more_info_requires_comment");
    return await postJson(`${url}/api/requests/${request.request_id}/answer`, secret, {
      status: "needs_more_info",
      comment,
      source: "terminal",
    });
  }

  if (!request.options.some((option) => option.id === answer)) {
    await tty.write(`Unknown option: ${answer}\n`);
    return await answerFromTerminal(url, secret, request);
  }
  await tty.write("Optional comment (Enter to skip)\n> ");
  const comment = await tty.readLine();
  return await postJson(`${url}/api/requests/${request.request_id}/answer`, secret, {
    status: "answered",
    choice: answer,
    comment,
    source: "terminal",
  });
}

async function postJson<T>(url: string, secret: string, body: unknown): Promise<T> {
  const response = await fetch(url, {
    method: "POST",
    headers: { ...authHeaders(secret), "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    throw new Error(`http_${response.status}:${await response.text()}`);
  }
  return await response.json() as T;
}

function authHeaders(secret: string): Record<string, string> {
  return { authorization: `Bearer ${secret}` };
}

async function readStdin(): Promise<string> {
  const chunks: Uint8Array[] = [];
  for await (const chunk of Deno.stdin.readable) chunks.push(chunk);
  return new TextDecoder().decode(concat(chunks));
}

function concat(chunks: Uint8Array[]): Uint8Array {
  const size = chunks.reduce((total, chunk) => total + chunk.length, 0);
  const out = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

type ParsedSse = { event: string; data: unknown };

function parseSse(text: string): ParsedSse {
  let event = "message";
  let data = "";
  for (const line of text.split("\n")) {
    if (line.startsWith("event: ")) event = line.slice("event: ".length);
    if (line.startsWith("data: ")) data += line.slice("data: ".length);
  }
  return { event, data: JSON.parse(data) };
}

type Tty = {
  write(text: string): Promise<void>;
  readLine(): Promise<string>;
};

async function openTty(): Promise<Tty> {
  const file = await Deno.open("/dev/tty", { read: true, write: true });
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  let buffered = "";

  return {
    async write(text: string) {
      await file.write(encoder.encode(text));
    },
    async readLine() {
      while (!buffered.includes("\n")) {
        const bytes = new Uint8Array(256);
        const read = await file.read(bytes);
        if (read === null) return buffered;
        buffered += decoder.decode(bytes.subarray(0, read));
      }
      const index = buffered.indexOf("\n");
      const line = buffered.slice(0, index).replace(/\r$/, "");
      buffered = buffered.slice(index + 1);
      return line;
    },
  };
}

function portFromUrl(value: string): number | undefined {
  try {
    const url = new URL(value);
    return url.port ? Number(url.port) : undefined;
  } catch {
    return undefined;
  }
}

function usage(): void {
  console.error("Usage: trebuchet <init|serve|ask>");
}
