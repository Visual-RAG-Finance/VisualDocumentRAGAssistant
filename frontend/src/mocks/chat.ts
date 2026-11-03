import type { StreamEvent } from "@/services/chatStream";
import type { Citation, ClosestDocument, Conversation, Message } from "@/types/api";

const NOT_COVERED_MESSAGE =
  "I couldn't find an answer in the documents you can access. These are the closest ones, in case one of them helps.";

const CLOSEST_DOCUMENTS: ClosestDocument[] = [
  {
    id: "d2",
    filename: "Employee_Handbook.pdf",
    summary: "Conduct, leave, benefits and workplace policies for all staff.",
    visibility: "shared",
  },
  {
    id: "d1",
    filename: "HR_Policy_2026.pdf",
    summary: "Annual leave, working hours, remote work and code of conduct.",
    visibility: "shared",
  },
  {
    id: "d5",
    filename: "Vendor_Invoices_Scan.pdf",
    summary: "Scanned supplier invoices and payment records.",
    visibility: "private",
  },
  {
    id: "d3",
    filename: "Q3_Safety_Audit.pdf",
    summary: "Workplace incidents and safety findings for the third quarter.",
    visibility: "shared",
  },
];

const MAX_CLOSEST_DOCUMENTS = 3;

const NOT_COVERED_IN_COLLECTION_MESSAGE =
  "I couldn't find an answer in this collection. These are its closest documents, in case one of them helps.";

const HR_CITATION: Citation = {
  position: 1,
  available: true,
  document_id: "d1",
  document_name: "HR_Policy_2026.pdf",
  page_number: 4,
  page_count: 18,
  visibility: "shared",
  kind: "text",
  is_scanned: false,
  bbox: { x0: 0.12, y0: 0.3, x1: 0.88, y1: 0.42 },
};

const HANDBOOK_CITATION: Citation = {
  position: 2,
  available: true,
  document_id: "d2",
  document_name: "Employee_Handbook.pdf",
  page_number: 12,
  page_count: 76,
  visibility: "shared",
  kind: "text",
  is_scanned: false,
  bbox: { x0: 0.12, y0: 0.55, x1: 0.88, y1: 0.66 },
};

const FIGURE_CITATION: Citation = {
  position: 1,
  available: true,
  document_id: "d3",
  document_name: "Q3_Safety_Audit.pdf",
  page_number: 11,
  page_count: 42,
  visibility: "shared",
  kind: "figure",
  is_scanned: false,
  bbox: { x0: 0.12, y0: 0.13, x1: 0.88, y1: 0.81 },
};

const SCANNED_CITATION: Citation = {
  position: 1,
  available: true,
  document_id: "d5",
  document_name: "Vendor_Invoices_Scan.pdf",
  page_number: 2,
  page_count: 24,
  visibility: "private",
  kind: "text",
  is_scanned: true,
  bbox: { x0: 0.08, y0: 0.26, x1: 0.92, y1: 0.4 },
};

const REMOVED_CITATION: Citation = {
  position: 2,
  available: false,
  document_id: null,
  document_name: "Employee_Handbook.pdf",
  page_number: 12,
  page_count: null,
  visibility: null,
  kind: null,
  is_scanned: null,
  bbox: null,
};

const LEAVE_ANSWER =
  "New employees receive 15 days of paid annual leave in their first year, accruing at 1.25 days per month. Up to 5 unused days can be carried over into the following year.";
const FIGURE_ANSWER = "Q4 had the most incidents, with 14, compared with 9 in Q3 (Figure 3).";
const INVOICE_ANSWER = "Invoice INV-2041 totals $4,820.00, due on 30 November 2026.";

function userMessage(id: string, content: string, created_at: string): Message {
  return {
    id,
    role: "user",
    content,
    evidence_status: null,
    citations: [],
    closest_documents: [],
    created_at,
  };
}

function groundedMessage(
  id: string,
  content: string,
  citations: Citation[],
  created_at: string,
): Message {
  return {
    id,
    role: "assistant",
    content,
    evidence_status: "grounded",
    citations,
    closest_documents: [],
    created_at,
  };
}

function notCoveredMessage(id: string, created_at: string): Message {
  return {
    id,
    role: "assistant",
    content: NOT_COVERED_MESSAGE,
    evidence_status: "not_covered",
    citations: [],
    closest_documents: CLOSEST_DOCUMENTS.slice(0, MAX_CLOSEST_DOCUMENTS),
    created_at,
  };
}

/** Which sample collection each sample chat searches. The rest search all documents. */
const SAMPLE_CHAT_COLLECTIONS: Record<string, string> = {
  c1: "col1",
  c5: "col1",
  c2: "col2",
};

export function createSampleConversations(): Conversation[] {
  const leaveQuestion = "How many days of annual leave do new employees get?";
  return [
    {
      id: "c1",
      title: "Leave policy questions",
      updated_at: "2026-11-03T02:15:00Z",
      messages: [
        userMessage("m1", leaveQuestion, "2026-11-03T02:14:00Z"),
        groundedMessage(
          "m2",
          LEAVE_ANSWER,
          [HR_CITATION, HANDBOOK_CITATION],
          "2026-11-03T02:15:00Z",
        ),
      ],
    },
    {
      id: "c2",
      title: "Q3 safety audit summary",
      updated_at: "2026-11-02T08:00:00Z",
      messages: [
        userMessage("m3", "Which quarter had the most incidents?", "2026-11-02T07:59:00Z"),
        groundedMessage("m4", FIGURE_ANSWER, [FIGURE_CITATION], "2026-11-02T08:00:00Z"),
      ],
    },
    {
      id: "c3",
      title: "Expense claim limits",
      updated_at: "2026-10-30T10:30:00Z",
      messages: [
        userMessage(
          "m5",
          "How much can I claim for parking at client sites?",
          "2026-10-30T10:29:00Z",
        ),
        notCoveredMessage("m6", "2026-10-30T10:30:00Z"),
      ],
    },
    {
      id: "c4",
      title: "Server room access rules",
      updated_at: "2026-10-28T09:30:00Z",
      messages: [userMessage("m7", "Who can enter the server room?", "2026-10-28T09:30:00Z")],
    },
    {
      id: "c5",
      title: "Old leave question",
      updated_at: "2026-10-20T09:30:00Z",
      messages: [
        userMessage("m8", leaveQuestion, "2026-10-20T09:29:00Z"),
        groundedMessage("m9", LEAVE_ANSWER, [HR_CITATION, REMOVED_CITATION], "2026-10-20T09:30:00Z"),
      ],
    },
    {
      id: "c6",
      title: "Supplier invoice total",
      updated_at: "2026-10-15T09:30:00Z",
      messages: [
        userMessage("m10", "How much is invoice INV-2041?", "2026-10-15T09:29:00Z"),
        groundedMessage("m11", INVOICE_ANSWER, [SCANNED_CITATION], "2026-10-15T09:30:00Z"),
      ],
    },
  ].map((conversation) => ({
    ...conversation,
    collection_id: SAMPLE_CHAT_COLLECTIONS[conversation.id] ?? null,
  }));
}

/** Past answers stay, but citations to a deleted document stop working (docs/PLAN.md). */
export function markCitationsUnavailable(conversations: Conversation[], documentId: string): void {
  for (const conversation of conversations) {
    for (const message of conversation.messages) {
      message.citations = message.citations.map((citation) =>
        citation.document_id === documentId
          ? {
              ...citation,
              available: false,
              document_id: null,
              page_count: null,
              visibility: null,
              kind: null,
              is_scanned: null,
              bbox: null,
            }
          : citation,
      );
      message.closest_documents = message.closest_documents.filter(
        (document) => document.id !== documentId,
      );
    }
  }
}

function splitIntoTokens(text: string): string[] {
  return text.match(/\S+\s*/g) ?? [];
}

let nextMessageId = 100;

/**
 * Produces events one at a time. Like the real backend, the question is saved first and the
 * answer is saved only when it finishes.
 */
export function* answerEvents(
  conversation: Conversation,
  question: string,
  isRetry: boolean,
  isDocumentAvailable: (documentId: string) => boolean,
): Generator<StreamEvent> {
  const now = new Date().toISOString();
  const lower = question.toLowerCase();

  let userMessageId = conversation.messages.at(-1)?.id ?? "";
  if (!isRetry) {
    userMessageId = `m${nextMessageId++}`;
    conversation.messages.push(userMessage(userMessageId, question, now));
    conversation.title ??= question.slice(0, 60);
  }
  conversation.updated_at = now;

  yield { event: "start", data: { user_message_id: userMessageId } };

  function* tokens(text: string): Generator<StreamEvent> {
    for (const token of splitIntoTokens(text)) yield { event: "token", data: { text: token } };
  }

  if (lower.includes("fail") && !isRetry) {
    yield* tokens("This partial answer is discarded");
    yield {
      event: "error",
      data: { code: "model_unavailable", message: "The model is unavailable." },
    };
    return;
  }

  // Only documents in scope can be cited: not deleted ones, and not ones outside the collection.
  const citedAvailable = (citations: Citation[]) =>
    citations
      .filter((citation) => citation.document_id && isDocumentAvailable(citation.document_id))
      .map((citation, index) => ({ ...citation, position: index + 1 }));
  const closest = CLOSEST_DOCUMENTS.filter((document) => isDocumentAvailable(document.id)).slice(
    0,
    MAX_CLOSEST_DOCUMENTS,
  );
  const notCoveredText = conversation.collection_id
    ? NOT_COVERED_IN_COLLECTION_MESSAGE
    : NOT_COVERED_MESSAGE;

  let message: Message;
  const matchedAnswer = lower.includes("leave")
    ? { text: LEAVE_ANSWER, citations: [HR_CITATION, HANDBOOK_CITATION] }
    : lower.includes("safety") || lower.includes("incident")
      ? { text: FIGURE_ANSWER, citations: [FIGURE_CITATION] }
      : lower.includes("invoice")
        ? { text: INVOICE_ANSWER, citations: [SCANNED_CITATION] }
        : null;
  const availableCitations = citedAvailable(matchedAnswer?.citations ?? []);
  const groundedAnswer =
    matchedAnswer && availableCitations.length > 0
      ? { text: matchedAnswer.text, citations: availableCitations }
      : null;

  if (groundedAnswer) {
    yield* tokens(groundedAnswer.text);
    yield { event: "citations", data: { citations: groundedAnswer.citations } };
    message = groundedMessage(
      `m${nextMessageId++}`,
      groundedAnswer.text,
      groundedAnswer.citations,
      now,
    );
  } else {
    yield {
      event: "not_covered",
      data: { message: notCoveredText, closest_documents: closest },
    };
    message = {
      ...notCoveredMessage(`m${nextMessageId++}`, now),
      content: notCoveredText,
      closest_documents: closest,
    };
  }

  conversation.messages.push(message);
  yield { event: "done", data: { message } };
}

export function sseResponse(events: Iterable<StreamEvent>, delayMs: number): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      for (const { event, data } of events) {
        if (delayMs > 0) await new Promise((resolve) => setTimeout(resolve, delayMs));
        controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
      }
      controller.close();
    },
  });
  return new Response(stream, { headers: { "Content-Type": "text/event-stream" } });
}
