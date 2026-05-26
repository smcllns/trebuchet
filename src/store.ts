import {
  type DecisionRequestInput,
  type DecisionResponse,
  parseDecisionRequestInput,
  parsePendingAnswer,
  type PendingAnswer,
  type RequestRecord,
} from "./schema.ts";

type EventRecord = {
  type: "request_created" | "request_resolved" | "request_cancelled" | "thread_updated";
  at: string;
  request_id?: string;
  thread_id?: string;
  request?: RequestRecord;
  response?: DecisionResponse;
};

export class RequestStore {
  readonly root: string;
  readonly requestDir: string;
  readonly eventPath: string;

  constructor(root: string) {
    this.root = root;
    this.requestDir = `${root}/requests`;
    this.eventPath = `${root}/events.jsonl`;
  }

  async createRequest(input: DecisionRequestInput): Promise<RequestRecord> {
    const parsed = parseDecisionRequestInput(input);
    await this.ensureDirs();

    const now = new Date().toISOString();
    const record: RequestRecord = {
      ...parsed,
      request_id: makeId("req"),
      thread_id: parsed.thread_id ?? makeId("thr"),
      status: "pending",
      created_at: now,
      updated_at: now,
    };

    await this.writeRecord(record);
    await this.appendEvent({
      type: parsed.thread_id ? "thread_updated" : "request_created",
      at: now,
      request_id: record.request_id,
      thread_id: record.thread_id,
      request: record,
    });
    return record;
  }

  async getRequest(requestId: string): Promise<RequestRecord | undefined> {
    try {
      const text = await Deno.readTextFile(this.pathFor(requestId));
      return JSON.parse(text) as RequestRecord;
    } catch (error) {
      if (error instanceof Deno.errors.NotFound) return undefined;
      throw error;
    }
  }

  async listAll(): Promise<RequestRecord[]> {
    await this.ensureDirs();
    const records: RequestRecord[] = [];
    for await (const entry of Deno.readDir(this.requestDir)) {
      if (!entry.isFile || !entry.name.endsWith(".json")) continue;
      const text = await Deno.readTextFile(`${this.requestDir}/${entry.name}`);
      records.push(JSON.parse(text) as RequestRecord);
    }
    records.sort((a, b) => a.created_at.localeCompare(b.created_at));
    return records;
  }

  async listPending(): Promise<RequestRecord[]> {
    return (await this.listAll()).filter((request) => request.status === "pending");
  }

  async resolveRequest(requestId: string, answer: PendingAnswer): Promise<DecisionResponse> {
    const parsed = parsePendingAnswer(answer);
    const record = await this.requireRequest(requestId);
    if (record.status !== "pending") {
      throw new Error(`already_resolved:${requestId}`);
    }

    const now = new Date().toISOString();
    const response: DecisionResponse = parsed.status === "answered"
      ? {
        request_id: record.request_id,
        thread_id: record.thread_id,
        status: "answered",
        choice: parsed.choice,
        comment: parsed.comment,
        source: parsed.source,
        resolved_at: now,
      }
      : {
        request_id: record.request_id,
        thread_id: record.thread_id,
        status: "needs_more_info",
        comment: parsed.comment,
        source: parsed.source,
        resolved_at: now,
      };

    const updated: RequestRecord = {
      ...record,
      status: response.status,
      updated_at: now,
      response,
    };

    await this.writeRecord(updated);
    await this.appendEvent({
      type: "request_resolved",
      at: now,
      request_id: updated.request_id,
      thread_id: updated.thread_id,
      request: updated,
      response,
    });
    return response;
  }

  async cancelRequest(requestId: string): Promise<RequestRecord> {
    const record = await this.requireRequest(requestId);
    if (record.status !== "pending") return record;

    const now = new Date().toISOString();
    const updated: RequestRecord = {
      ...record,
      status: "cancelled",
      updated_at: now,
    };
    await this.writeRecord(updated);
    await this.appendEvent({
      type: "request_cancelled",
      at: now,
      request_id: updated.request_id,
      thread_id: updated.thread_id,
      request: updated,
    });
    return updated;
  }

  private async requireRequest(requestId: string): Promise<RequestRecord> {
    const record = await this.getRequest(requestId);
    if (!record) throw new Error(`request_not_found:${requestId}`);
    return record;
  }

  private async ensureDirs(): Promise<void> {
    await Deno.mkdir(this.requestDir, { recursive: true });
  }

  private pathFor(requestId: string): string {
    return `${this.requestDir}/${requestId}.json`;
  }

  private async writeRecord(record: RequestRecord): Promise<void> {
    await this.ensureDirs();
    const path = this.pathFor(record.request_id);
    const tmp = `${path}.tmp-${crypto.randomUUID()}`;
    await Deno.writeTextFile(tmp, `${JSON.stringify(record, null, 2)}\n`);
    await Deno.rename(tmp, path);
  }

  private async appendEvent(event: EventRecord): Promise<void> {
    await this.ensureDirs();
    await Deno.writeTextFile(this.eventPath, `${JSON.stringify(event)}\n`, { append: true });
  }
}

function makeId(prefix: string): string {
  const stamp = new Date().toISOString().replaceAll(/[-:.TZ]/g, "").slice(0, 14);
  return `${prefix}_${stamp}_${crypto.randomUUID().slice(0, 8)}`;
}
