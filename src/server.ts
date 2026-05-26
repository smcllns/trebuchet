import { EventHub, type SseEvent, sseResponse } from "./events.ts";
import { parseDecisionRequestInput, parsePendingAnswer } from "./schema.ts";
import { RequestStore } from "./store.ts";

export type HandlerOptions = {
  stateDir: string;
  secret: string;
  hub?: EventHub;
};

type JsonValue = Record<string, unknown> | unknown[];

export function createHandler(options: HandlerOptions): (request: Request) => Promise<Response> {
  const store = new RequestStore(options.stateDir);
  const hub = options.hub ?? new EventHub();

  return async (request: Request): Promise<Response> => {
    const url = new URL(request.url);

    if (url.pathname === "/" && request.method === "GET") {
      return staticFile("index.html", "text/html");
    }

    if (url.pathname === "/styles.css" && request.method === "GET") {
      return staticFile("styles.css", "text/css");
    }

    if (url.pathname === "/app.js" && request.method === "GET") {
      return staticFile("app.js", "text/javascript");
    }

    if (url.pathname === "/api/unlock" && request.method === "POST") {
      try {
        const body = await request.json();
        if (body.secret !== options.secret) return json({ error: "unauthorized" }, 401);
        return json({ ok: true }, 200, {
          "set-cookie":
            `trebuchet_secret=${options.secret}; Path=/; SameSite=Lax; Max-Age=31536000`,
        });
      } catch (error) {
        return json({ error: errorMessage(error) }, 400);
      }
    }

    if (url.pathname.startsWith("/api/") && !isAuthorized(request, options.secret)) {
      return json({ error: "unauthorized" }, 401);
    }

    if (url.pathname === "/api/requests" && request.method === "GET") {
      return json({ requests: await store.listPending() });
    }

    if (url.pathname === "/api/requests" && request.method === "POST") {
      try {
        const input = parseDecisionRequestInput(await request.json());
        const record = await store.createRequest(input);
        hub.emit(input.thread_id ? "thread_updated" : "request_created", { request: record });
        return json(record, 201);
      } catch (error) {
        return json({ error: errorMessage(error) }, 400);
      }
    }

    if (url.pathname === "/api/events" && request.method === "GET") {
      return sseResponse(hub.stream());
    }

    const answerMatch = url.pathname.match(/^\/api\/requests\/([^/]+)\/answer$/);
    if (answerMatch && request.method === "POST") {
      try {
        const answer = parsePendingAnswer(await request.json());
        const response = await store.resolveRequest(answerMatch[1], answer);
        hub.emit("request_resolved", {
          request_id: response.request_id,
          thread_id: response.thread_id,
          response,
        });
        return json(response);
      } catch (error) {
        if (errorMessage(error).startsWith("already_resolved:")) {
          return json({ error: "already_resolved" }, 409);
        }
        return json({ error: errorMessage(error) }, 400);
      }
    }

    const requestEventsMatch = url.pathname.match(/^\/api\/requests\/([^/]+)\/events$/);
    if (requestEventsMatch && request.method === "GET") {
      const requestId = requestEventsMatch[1];
      return sseResponse(hub.stream((event) => requestEventFilter(requestId, event)));
    }

    const requestMatch = url.pathname.match(/^\/api\/requests\/([^/]+)$/);
    if (requestMatch && request.method === "DELETE") {
      const record = await store.cancelRequest(requestMatch[1]);
      hub.emit("request_cancelled", {
        request_id: record.request_id,
        thread_id: record.thread_id,
      });
      return new Response(null, { status: 204 });
    }

    return json({ error: "not_found" }, 404);
  };
}

function requestEventFilter(requestId: string, event: SseEvent): SseEvent | undefined {
  const data = event.data as { request_id?: string; response?: { request_id?: string } };
  const eventRequestId = data.request_id ?? data.response?.request_id;
  if (event.type === "request_resolved" && eventRequestId === requestId) {
    return { type: "resolved", data: { response: data.response } };
  }
  if (event.type === "request_cancelled" && eventRequestId === requestId) {
    return { type: "cancelled", data };
  }
  return undefined;
}

function isAuthorized(request: Request, secret: string): boolean {
  const header = request.headers.get("authorization");
  if (header === `Bearer ${secret}`) return true;
  const cookie = request.headers.get("cookie") ?? "";
  return cookie.split(";").map((part) => part.trim()).includes(`trebuchet_secret=${secret}`);
}

export function startServer(options: HandlerOptions & { hostname?: string; port?: number }) {
  const hostname = options.hostname ?? "0.0.0.0";
  const port = options.port ?? 8787;
  const handler = createHandler(options);
  return Deno.serve({ hostname, port }, handler);
}

function json(
  value: JsonValue | Record<string, unknown>,
  status = 200,
  headers: HeadersInit = {},
): Response {
  return new Response(JSON.stringify(value), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

async function staticFile(name: string, contentType: string): Promise<Response> {
  const url = new URL(`./ui/${name}`, import.meta.url);
  try {
    return new Response(await Deno.readTextFile(url), {
      headers: { "content-type": `${contentType}; charset=utf-8` },
    });
  } catch (error) {
    return json({ error: errorMessage(error) }, 500);
  }
}
