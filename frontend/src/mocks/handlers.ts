import { http, HttpResponse, type JsonBodyType } from "msw";

import { readToken } from "@/auth/mockAuth";
import { answerEvents, createSampleConversations, sseResponse } from "@/mocks/chat";
import type {
  AdminUser,
  ApiErrorBody,
  ApiList,
  Conversation,
  ConversationSummary,
  Document,
  Me,
  PublicConfig,
  Role,
  Scope,
} from "@/types/api";

// Sample data from the prototype, following docs/API_CONTRACT.md. Handlers for uploads, deletes,
// and page images are added with their screens.
const users: AdminUser[] = [
  {
    id: "u1",
    display_name: "Sophea Chan",
    email: "sophea.chan@company.com",
    role: "employee",
    last_login_at: "2026-11-03T02:15:00Z",
  },
  {
    id: "u2",
    display_name: "Dara Sok",
    email: "dara.sok@company.com",
    role: "admin",
    last_login_at: "2026-11-03T01:00:00Z",
  },
  {
    id: "u3",
    display_name: "Vannak Heng",
    email: "vannak.heng@company.com",
    role: "editor",
    last_login_at: "2026-11-02T04:45:00Z",
  },
  {
    id: "u4",
    display_name: "Maly Pich",
    email: "maly.pich@company.com",
    role: "employee",
    last_login_at: "2026-10-28T06:20:00Z",
  },
];

type SampleDocument = Pick<
  Document,
  "id" | "filename" | "visibility" | "status" | "stage" | "progress" | "page_count" | "uploaded_at"
>;

const sampleDocuments: SampleDocument[] = [
  {
    id: "d1",
    filename: "HR_Policy_2026.pdf",
    visibility: "shared",
    status: "ready",
    stage: null,
    progress: null,
    page_count: 18,
    uploaded_at: "2026-10-12T03:00:00Z",
  },
  {
    id: "d2",
    filename: "Employee_Handbook.pdf",
    visibility: "shared",
    status: "ready",
    stage: null,
    progress: null,
    page_count: 76,
    uploaded_at: "2026-09-15T03:00:00Z",
  },
  {
    id: "d3",
    filename: "Q3_Safety_Audit.pdf",
    visibility: "shared",
    status: "ready",
    stage: null,
    progress: null,
    page_count: 42,
    uploaded_at: "2026-10-03T03:00:00Z",
  },
  {
    id: "d4",
    filename: "My_Contract_Draft.pdf",
    visibility: "private",
    status: "ready",
    stage: null,
    progress: null,
    page_count: 9,
    uploaded_at: "2026-10-28T03:00:00Z",
  },
  {
    id: "d5",
    filename: "Vendor_Invoices_Scan.pdf",
    visibility: "private",
    status: "processing",
    stage: "ocr",
    progress: 60,
    page_count: 24,
    uploaded_at: "2026-11-03T03:00:00Z",
  },
];

// Returning plain Response lets one handler send both its data type and an error body.
function json<T>(body: T, status = 200): Response {
  return HttpResponse.json(body as JsonBodyType, { status });
}

function errorResponse(status: number, code: string, message: string): Response {
  return json<ApiErrorBody>({ code, message }, status);
}

function toDocument(sample: SampleDocument, role: Role): Document {
  const canManage = sample.visibility === "private" || role === "editor" || role === "admin";
  return {
    ...sample,
    error: null,
    owner: null,
    can_open: sample.status === "ready",
    can_delete: canManage,
    can_retry: false,
  };
}

function signedInUser(request: Request): Me | null {
  const token = request.headers.get("Authorization")?.replace(/^Bearer /, "");
  return token ? readToken(token) : null;
}

const conversationNotFound = () =>
  errorResponse(404, "conversation_not_found", "Conversation not found.");

const unauthorized = () => errorResponse(401, "unauthorized", "Sign in to continue.");

/** Applies the contract's sign-in and role checks before responding. */
function withRole(request: Request, respond: (role: Role) => Response): Response {
  const user = signedInUser(request);
  if (!user) return unauthorized();
  if (!user.role) {
    return errorResponse(403, "no_role", "Your account has no role for this application.");
  }
  return respond(user.role);
}

// Sample documents and conversations are the same for every mock user.
export function createHandlers({ delayMs = 40 }: { delayMs?: number } = {}) {
  const conversations = createSampleConversations();

  const findConversation = (id: unknown) => conversations.find((item) => item.id === id);

  const streamAnswer = (conversation: Conversation, question: string, isRetry: boolean) =>
    sseResponse(answerEvents(conversation, question, isRetry), delayMs);

  return [
    http.get("/api/config", () =>
      json<PublicConfig>({
        oidc_issuer_url: "http://localhost:8080/realms/company",
        oidc_client_id: "rag-assistant",
        identity_admin_url: "http://localhost:8080/admin/company/console/",
      }),
    ),

    http.get("/api/me", ({ request }) => {
      const user = signedInUser(request);
      return user ? json<Me>(user) : unauthorized();
    }),

    http.get("/api/scope", ({ request }) =>
      withRole(request, () => {
        const ready = sampleDocuments.filter((document) => document.status === "ready");
        return json<Scope>({
          shared_documents: ready.filter((document) => document.visibility === "shared").length,
          private_documents: ready.filter((document) => document.visibility === "private").length,
        });
      }),
    ),

    http.get("/api/documents", ({ request }) =>
      withRole(request, (role) =>
        json<ApiList<Document>>({
          items: sampleDocuments.map((document) => toDocument(document, role)),
          total: sampleDocuments.length,
        }),
      ),
    ),

    http.get("/api/conversations", ({ request }) =>
      withRole(request, () => {
        const sorted = [...conversations].sort((a, b) => b.updated_at.localeCompare(a.updated_at));
        return json<ApiList<ConversationSummary>>({
          items: sorted.map(({ id, title, updated_at }) => ({ id, title, updated_at })),
          total: sorted.length,
        });
      }),
    ),

    http.post("/api/conversations", ({ request }) =>
      withRole(request, () => {
        const conversation: Conversation = {
          id: `c${Date.now()}`,
          title: null,
          updated_at: new Date().toISOString(),
          messages: [],
        };
        conversations.push(conversation);
        const { id, title, updated_at } = conversation;
        return json<ConversationSummary>({ id, title, updated_at }, 201);
      }),
    ),

    http.get("/api/conversations/:id", ({ request, params }) =>
      withRole(request, () => {
        const conversation = findConversation(params.id);
        return conversation ? json<Conversation>(conversation) : conversationNotFound();
      }),
    ),

    http.delete("/api/conversations/:id", ({ request, params }) =>
      withRole(request, () => {
        const index = conversations.findIndex((item) => item.id === params.id);
        if (index < 0) return conversationNotFound();
        conversations.splice(index, 1);
        return new Response(null, { status: 204 });
      }),
    ),

    http.post("/api/conversations/:id/messages", async ({ request, params }) => {
      const { content } = (await request.clone().json()) as { content: string };
      return withRole(request, () => {
        const conversation = findConversation(params.id);
        if (!conversation) return conversationNotFound();
        const question = content.trim();
        if (!question || question.length > 4000) {
          return errorResponse(422, "invalid_question", "Enter 1 to 4000 characters.");
        }
        return streamAnswer(conversation, question, false);
      });
    }),

    http.post("/api/messages/:id/retry", ({ request, params }) =>
      withRole(request, () => {
        const conversation = conversations.find((item) =>
          item.messages.some((message) => message.id === params.id),
        );
        const last = conversation?.messages.at(-1);
        if (!conversation || !last) return errorResponse(404, "message_not_found", "Not found.");
        if (last.id !== params.id || last.role !== "user") {
          return errorResponse(409, "already_answered", "This question already has an answer.");
        }
        return streamAnswer(conversation, last.content, true);
      }),
    ),

    http.get("/api/admin/users", ({ request }) =>
      withRole(request, (role) =>
        role === "admin"
          ? json<ApiList<AdminUser>>({ items: users, total: users.length })
          : errorResponse(403, "admin_required", "Admin access required."),
      ),
    ),
  ];
}
