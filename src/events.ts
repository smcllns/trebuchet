export type SseEvent = {
  type: string;
  data: unknown;
};

type Subscriber = {
  enqueue: (event: SseEvent) => void;
  close: () => void;
};

export class EventHub {
  private subscribers = new Set<Subscriber>();

  emit(type: string, data: unknown): void {
    for (const subscriber of this.subscribers) {
      subscriber.enqueue({ type, data });
    }
  }

  stream(filter: (event: SseEvent) => SseEvent | undefined = (event) => event): ReadableStream {
    let subscriber: Subscriber | undefined;
    return new ReadableStream({
      start: (controller) => {
        subscriber = {
          enqueue: (event) => {
            const mapped = filter(event);
            if (mapped) controller.enqueue(formatSseEvent(mapped.type, mapped.data));
          },
          close: () => controller.close(),
        };
        this.subscribers.add(subscriber);
      },
      cancel: () => {
        if (subscriber) this.subscribers.delete(subscriber);
      },
    });
  }
}

export function formatSseEvent(type: string, data: unknown): string {
  return `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`;
}

export function sseResponse(stream: ReadableStream): Response {
  return new Response(stream.pipeThrough(new TextEncoderStream()), {
    headers: {
      "content-type": "text/event-stream",
      "cache-control": "no-cache",
      connection: "keep-alive",
    },
  });
}
