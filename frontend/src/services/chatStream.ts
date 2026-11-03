import { assertOk, authHeaders } from "@/services/api";
import type { Citation, ClosestDocument, Message } from "@/types/api";

// Answer stream from docs/API_CONTRACT.md section 6. This uses fetch because EventSource can't
// send a POST request or a Bearer token.

export type StreamEvent =
  | { event: "start"; data: { user_message_id: string } }
  | { event: "token"; data: { text: string } }
  | { event: "citations"; data: { citations: Citation[] } }
  | { event: "not_covered"; data: { message: string; closest_documents: ClosestDocument[] } }
  | { event: "error"; data: { code: string; message: string } }
  | { event: "done"; data: { message: Message } };

const KNOWN_EVENTS = new Set(["start", "token", "citations", "not_covered", "error", "done"]);

/** Parses one server-sent event. Pings and unknown events return null. */
export function parseEventBlock(block: string): StreamEvent | null {
  let event = "";
  const data: string[] = [];
  for (const line of block.split("\n")) {
    if (line.startsWith("event:")) event = line.slice(6).trim();
    if (line.startsWith("data:")) data.push(line.slice(5).trimStart());
  }
  if (!KNOWN_EVENTS.has(event)) return null;
  return { event, data: JSON.parse(data.join("\n")) } as StreamEvent;
}

/** Calls onEvent for each event. Network chunks can split an event, so text is buffered. */
export async function readEventStream(
  response: Response,
  onEvent: (event: StreamEvent) => void,
): Promise<void> {
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    buffer += value.replaceAll("\r\n", "\n");
    const blocks = buffer.split("\n\n");
    buffer = blocks.pop() ?? "";
    for (const block of blocks) {
      const event = parseEventBlock(block);
      if (event) onEvent(event);
    }
  }
}

export async function sendQuestion(
  conversationId: string,
  content: string,
  signal: AbortSignal,
): Promise<Response> {
  const response = await fetch(`/api/conversations/${conversationId}/messages`, {
    method: "POST",
    headers: { ...authHeaders(), "Content-Type": "application/json" },
    body: JSON.stringify({ content }),
    signal,
  });
  await assertOk(response);
  return response;
}

export async function retryQuestion(messageId: string, signal: AbortSignal): Promise<Response> {
  const response = await fetch(`/api/messages/${messageId}/retry`, {
    method: "POST",
    headers: authHeaders(),
    signal,
  });
  await assertOk(response);
  return response;
}
