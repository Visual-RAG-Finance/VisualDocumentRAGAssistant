import { describe, expect, it } from "vitest";

import { parseEventBlock, readEventStream, type StreamEvent } from "@/services/chatStream";

function responseFrom(chunks: string[]): Response {
  const encoder = new TextEncoder();
  return new Response(
    new ReadableStream({
      start(controller) {
        for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
        controller.close();
      },
    }),
  );
}

async function collect(chunks: string[]): Promise<StreamEvent[]> {
  const events: StreamEvent[] = [];
  await readEventStream(responseFrom(chunks), (event) => events.push(event));
  return events;
}

describe("answer stream", () => {
  it("parses an event", () => {
    expect(parseEventBlock('event: token\ndata: {"text":"Hi"}')).toEqual({
      event: "token",
      data: { text: "Hi" },
    });
  });

  it("ignores pings and unknown events", () => {
    expect(parseEventBlock("event: ping\ndata:")).toBeNull();
    expect(parseEventBlock('event: other\ndata: {"a":1}')).toBeNull();
  });

  it("handles an event split across network chunks", async () => {
    const events = await collect(['event: tok', 'en\ndata: {"text":"Hi"}\n', "\n"]);

    expect(events).toEqual([{ event: "token", data: { text: "Hi" } }]);
  });

  it("handles several events in one chunk and Windows line endings", async () => {
    const events = await collect([
      'event: token\r\ndata: {"text":"A"}\r\n\r\nevent: token\r\ndata: {"text":"B"}\r\n\r\n',
    ]);

    expect(events.map((event) => event.data)).toEqual([{ text: "A" }, { text: "B" }]);
  });
});
