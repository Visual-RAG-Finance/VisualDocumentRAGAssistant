import { http, HttpResponse, type JsonBodyType } from "msw";

import { readToken } from "@/auth/mockAuth";
import {
  answerEvents,
  createSampleConversations,
  markCitationsUnavailable,
  sseResponse,
} from "@/mocks/chat";
import { createDocumentStore } from "@/mocks/documents";
import { samplePageSvg } from "@/mocks/pageImage";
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

// Placeholder APIs with sample data from the prototype, following docs/API_CONTRACT.md.
const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();

const users: AdminUser[] = [
  {
    id: "u1",
    display_name: "Sophea Chan",
    email: "sophea.chan@company.com",
    role: "employee",
    last_login_at: daysAgo(0),
  },
  {
    id: "u2",
    display_name: "Dara Sok",
    email: "dara.sok@company.com",
    role: "admin",
    last_login_at: daysAgo(0),
  },
  {
    id: "u3",
    display_name: "Vannak Heng",
    email: "vannak.heng@company.com",
    role: "editor",
    last_login_at: daysAgo(1),
  },
  {
    id: "u4",
    display_name: "Maly Pich",
    email: "maly.pich@company.com",
    role: "employee",
    last_login_at: daysAgo(6),
  },
];

// Returning plain Response lets one handler send both its data type and an error body.
function json<T>(body: T, status = 200): Response {
  return HttpResponse.json(body as JsonBodyType, { status });
}

function errorResponse(status: number, code: string, message: string): Response {
  return json<ApiErrorBody>({ code, message }, status);
}

function signedInUser(request: Request): Me | null {
  const token = request.headers.get("Authorization")?.replace(/^Bearer /, "");
  return token ? readToken(token) : null;
}

// A placeholder value: the real limit, MAX_UPLOAD_MB, is an open team decision.
const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

const documentNotFound = () => errorResponse(404, "document_not_found", "Document not found.");

const conversationNotFound = () =>
  errorResponse(404, "conversation_not_found", "Conversation not found.");

const unauthorized = () => errorResponse(401, "unauthorized", "Sign in to continue.");

/** Applies the contract's sign-in and role checks before responding. */
function withRole(request: Request, respond: (role: Role, user: Me) => Response): Response {
  const user = signedInUser(request);
  if (!user) return unauthorized();
  if (!user.role) {
    return errorResponse(403, "no_role", "Your account has no role for this application.");
  }
  return respond(user.role, user);
}

// Sample conversations are the same for every mock user.
export function createHandlers({
  delayMs = 40,
  processingMs = 12_000,
}: { delayMs?: number; processingMs?: number } = {}) {
  const conversations = createSampleConversations();
  const store = createDocumentStore(processingMs);

  const findConversation = (id: unknown) => conversations.find((item) => item.id === id);

  const streamAnswer = (conversation: Conversation, question: string, isRetry: boolean) =>
    sseResponse(answerEvents(conversation, question, isRetry, store.isAvailable), delayMs);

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
      withRole(request, (_role, user) => {
        const ready = store
          .all()
          .filter((document) => document.status === "ready" && store.canAccess(document, user));
        return json<Scope>({
          shared_documents: ready.filter((document) => document.visibility === "shared").length,
          private_documents: ready.filter((document) => document.visibility === "private").length,
        });
      }),
    ),

    http.get("/api/documents", ({ request }) =>
      withRole(request, (role, user) => {
        const url = new URL(request.url);
        const search = url.searchParams.get("search")?.trim().toLowerCase() ?? "";
        const visibility = url.searchParams.get("visibility") ?? "all";
        const scope = url.searchParams.get("scope") ?? "accessible";
        if (scope === "all" && role !== "admin") {
          return errorResponse(403, "admin_required", "Admin access required.");
        }
        const items = store
          .all()
          .filter((document) => scope === "all" || store.canAccess(document, user))
          .filter((document) => visibility === "all" || document.visibility === visibility)
          .filter((document) => document.filename.toLowerCase().includes(search))
          .map((document) => store.toDocument(document, user, scope === "all"));
        return json<ApiList<Document>>({ items, total: items.length });
      }),
    ),

    http.post("/api/documents", async ({ request }) => {
      const form = await request.clone().formData();
      const file = form.get("file");
      const visibility = form.get("visibility") === "shared" ? "shared" : "private";
      return withRole(request, (role, user) => {
        if (visibility === "shared" && role === "employee") {
          return errorResponse(
            403,
            "editor_required",
            "Only editors and admins can upload shared documents.",
          );
        }
        if (!file || typeof file === "string" || !file.name.toLowerCase().endsWith(".pdf")) {
          return errorResponse(415, "not_a_pdf", "Only PDF files can be uploaded.");
        }
        if (file.size > MAX_UPLOAD_BYTES) {
          return errorResponse(413, "file_too_large", "This file is too large to upload.");
        }
        return json<Document>(store.toDocument(store.add(file.name, visibility, user), user), 201);
      });
    }),

    http.get("/api/documents/:id", ({ request, params }) =>
      withRole(request, (_role, user) => {
        const document = store.find(params.id);
        return document && document.status === "ready" && store.canAccess(document, user)
          ? json<Document>(store.toDocument(document, user))
          : documentNotFound();
      }),
    ),

    http.delete("/api/documents/:id", ({ request, params }) =>
      withRole(request, (_role, user) => {
        const document = store.find(params.id);
        if (!document || !store.canAccess(document, user)) return documentNotFound();
        if (!store.canManage(document, user)) {
          return errorResponse(
            403,
            "editor_required",
            "Only editors and admins can delete shared documents.",
          );
        }
        store.remove(document);
        markCitationsUnavailable(conversations, document.id);
        return new Response(null, { status: 204 });
      }),
    ),

    http.post("/api/documents/:id/retry", ({ request, params }) =>
      withRole(request, (_role, user) => {
        const document = store.find(params.id);
        if (!document || !store.canAccess(document, user)) return documentNotFound();
        if (!store.canManage(document, user)) {
          return errorResponse(403, "editor_required", "You can't retry this document.");
        }
        if (document.status !== "failed") {
          return errorResponse(409, "not_failed", "Only a failed document can be retried.");
        }
        store.retry(document);
        return json<Document>(store.toDocument(document, user), 202);
      }),
    ),

    http.get("/api/documents/:id/pages/:page/image", ({ request, params }) =>
      withRole(request, (_role, user) => {
        const document = store.find(params.id);
        const page = Number(params.page);
        if (
          !document ||
          document.status !== "ready" ||
          !store.canAccess(document, user) ||
          !(page >= 1 && page <= (document.page_count ?? 0))
        ) {
          return documentNotFound();
        }
        return new Response(samplePageSvg(document.filename, page), {
          headers: { "Content-Type": "image/svg+xml", "Cache-Control": "private" },
        });
      }),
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

    // UI-only stage: an API without a placeholder answers here and never leaves the browser.
    http.all("/api/*", () =>
      errorResponse(501, "not_implemented", "This API placeholder isn't built yet."),
    ),
  ];
}
