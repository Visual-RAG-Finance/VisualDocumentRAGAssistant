import { http, HttpResponse, type JsonBodyType } from "msw";

import { readToken } from "@/auth/mockAuth";
import {
  answerEvents,
  createSampleConversations,
  markCitationsUnavailable,
  sseResponse,
} from "@/mocks/chat";
import { createDocumentStore, SIGNED_IN_USER, type StoredDocument } from "@/mocks/documents";
import { samplePageSvg } from "@/mocks/pageImage";
import type {
  AdminUser,
  ApiErrorBody,
  ApiList,
  Collection,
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

const collectionNotFound = () =>
  errorResponse(404, "collection_not_found", "Collection not found.");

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

interface StoredCollection {
  id: string;
  ownerId: string;
  name: string;
  document_ids: string[];
  updated_at: string;
}

// Sample conversations are the same for every mock user.
export function createHandlers({
  delayMs = 40,
  processingMs = 12_000,
}: { delayMs?: number; processingMs?: number } = {}) {
  const conversations = createSampleConversations();
  const store = createDocumentStore(processingMs);

  const findConversation = (id: unknown) => conversations.find((item) => item.id === id);

  // Sample collections belong to whichever demo account is signed in, except one that shows
  // another user's collection staying hidden.
  const collections: StoredCollection[] = [
    {
      id: "col1",
      ownerId: SIGNED_IN_USER,
      name: "HR questions",
      document_ids: ["d1", "d2"],
      updated_at: "2026-10-28T03:00:00Z",
    },
    {
      id: "col2",
      ownerId: SIGNED_IN_USER,
      name: "Safety audits",
      document_ids: ["d3"],
      updated_at: "2026-10-12T03:00:00Z",
    },
    {
      id: "col3",
      ownerId: "u4",
      name: "Maly's claims",
      document_ids: ["d8"],
      updated_at: "2026-10-25T03:00:00Z",
    },
  ];

  const findOwnCollection = (id: unknown, user: Me) =>
    collections.find(
      (item) => item.id === id && (item.ownerId === SIGNED_IN_USER || item.ownerId === user.id),
    );

  function toCollection(collection: StoredCollection, user: Me): Collection {
    const accessible = collection.document_ids
      .map((id) => store.find(id))
      .filter((document) => document && store.canAccess(document, user));
    return {
      id: collection.id,
      name: collection.name,
      document_ids: collection.document_ids,
      document_names: accessible.flatMap((document) => (document ? [document.filename] : [])),
      document_count: accessible.length,
      ready_document_count: accessible.filter((document) => document?.status === "ready").length,
      updated_at: collection.updated_at,
    };
  }

  // Lists only this user's collections, so other users' choices are never revealed.
  const documentFor = (document: StoredDocument, user: Me, includeOwner = false) =>
    store.toDocument(
      document,
      user,
      includeOwner,
      collections
        .filter(
          (item) => findOwnCollection(item.id, user) && item.document_ids.includes(document.id),
        )
        .map((item) => item.id),
    );

  /** Returns an error for invalid input. A collection can't hold a document the user can't access. */
  function collectionInputError(name: unknown, documentIds: unknown, user: Me): Response | null {
    if (typeof name !== "string" || !name.trim() || name.trim().length > 60) {
      return errorResponse(422, "invalid_name", "Enter a name of 1 to 60 characters.");
    }
    const ids = Array.isArray(documentIds) ? documentIds : [];
    const allAccessible = ids.every((id) => {
      const document = store.find(id);
      return document && store.canAccess(document, user);
    });
    return allAccessible
      ? null
      : errorResponse(422, "invalid_documents", "Some of these documents aren't available.");
  }

  const streamAnswer = (conversation: Conversation, question: string, isRetry: boolean) => {
    const scope = collections.find((item) => item.id === conversation.collection_id);
    const isInScope = (documentId: string) =>
      store.isAvailable(documentId) && (!scope || scope.document_ids.includes(documentId));
    return sseResponse(answerEvents(conversation, question, isRetry, isInScope), delayMs);
  };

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
        const collectionId = url.searchParams.get("collection_id");
        if (scope === "all" && role !== "admin") {
          return errorResponse(403, "admin_required", "Admin access required.");
        }
        const items = store
          .all()
          .filter((document) => scope === "all" || store.canAccess(document, user))
          .filter((document) => visibility === "all" || document.visibility === visibility)
          .filter((document) => document.filename.toLowerCase().includes(search))
          .filter((document) => {
            if (!collectionId) return true;
            return findOwnCollection(collectionId, user)?.document_ids.includes(document.id);
          })
          .map((document) => documentFor(document, user, scope === "all"));
        return json<ApiList<Document>>({ items, total: items.length });
      }),
    ),

    http.post("/api/documents", async ({ request }) => {
      const form = await request.clone().formData();
      const file = form.get("file");
      const visibility = form.get("visibility") === "shared" ? "shared" : "private";
      const collectionId = form.get("collection_id");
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
        const collection = collectionId ? findOwnCollection(collectionId, user) : null;
        if (collectionId && !collection) return collectionNotFound();
        const document = store.add(file.name, visibility, user);
        collection?.document_ids.push(document.id);
        return json<Document>(documentFor(document, user), 201);
      });
    }),

    http.get("/api/documents/:id", ({ request, params }) =>
      withRole(request, (_role, user) => {
        const document = store.find(params.id);
        return document && document.status === "ready" && store.canAccess(document, user)
          ? json<Document>(documentFor(document, user))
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
        for (const collection of collections) {
          collection.document_ids = collection.document_ids.filter((id) => id !== document.id);
        }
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
        return json<Document>(documentFor(document, user), 202);
      }),
    ),

    http.put("/api/documents/:id/collections", async ({ request, params }) => {
      const body = (await request.clone().json()) as { collection_ids?: string[] };
      return withRole(request, (_role, user) => {
        const document = store.find(params.id);
        if (!document || !store.canAccess(document, user)) return documentNotFound();
        const wanted = body.collection_ids ?? [];
        if (!wanted.every((id) => findOwnCollection(id, user))) return collectionNotFound();
        // Only links change. The document itself isn't copied or edited.
        for (const collection of collections) {
          if (!findOwnCollection(collection.id, user)) continue;
          const linked = collection.document_ids.includes(document.id);
          if (wanted.includes(collection.id) === linked) continue;
          collection.document_ids = linked
            ? collection.document_ids.filter((id) => id !== document.id)
            : [...collection.document_ids, document.id];
          collection.updated_at = new Date().toISOString();
        }
        return json<Document>(documentFor(document, user));
      });
    }),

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
          items: sorted.map(({ id, title, collection_id, updated_at }) => ({
            id,
            title,
            collection_id,
            updated_at,
          })),
          total: sorted.length,
        });
      }),
    ),

    http.post("/api/conversations", async ({ request }) => {
      const body = (await request.clone().json().catch(() => ({}))) as {
        collection_id?: string | null;
      };
      return withRole(request, (_role, user) => {
        const collectionId = body.collection_id ?? null;
        if (collectionId && !findOwnCollection(collectionId, user)) return collectionNotFound();
        const conversation: Conversation = {
          id: `c${Date.now()}`,
          title: null,
          collection_id: collectionId,
          updated_at: new Date().toISOString(),
          messages: [],
        };
        conversations.push(conversation);
        const { id, title, collection_id, updated_at } = conversation;
        return json<ConversationSummary>({ id, title, collection_id, updated_at }, 201);
      });
    }),

    http.get("/api/collections", ({ request }) =>
      withRole(request, (_role, user) => {
        const items = collections
          .filter((item) => findOwnCollection(item.id, user))
          .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
          .map((item) => toCollection(item, user));
        return json<ApiList<Collection>>({ items, total: items.length });
      }),
    ),

    http.post("/api/collections", async ({ request }) => {
      const body = (await request.clone().json()) as { name?: unknown; document_ids?: unknown };
      return withRole(request, (_role, user) => {
        const error = collectionInputError(body.name, body.document_ids, user);
        if (error) return error;
        const collection: StoredCollection = {
          id: `col${Date.now()}`,
          ownerId: user.id,
          name: (body.name as string).trim(),
          document_ids: (body.document_ids as string[] | undefined) ?? [],
          updated_at: new Date().toISOString(),
        };
        collections.push(collection);
        return json<Collection>(toCollection(collection, user), 201);
      });
    }),

    http.get("/api/collections/:id", ({ request, params }) =>
      withRole(request, (_role, user) => {
        const collection = findOwnCollection(params.id, user);
        return collection ? json<Collection>(toCollection(collection, user)) : collectionNotFound();
      }),
    ),

    http.patch("/api/collections/:id", async ({ request, params }) => {
      const body = (await request.clone().json()) as { name?: unknown; document_ids?: unknown };
      return withRole(request, (_role, user) => {
        const collection = findOwnCollection(params.id, user);
        if (!collection) return collectionNotFound();
        const error = collectionInputError(
          body.name ?? collection.name,
          body.document_ids ?? collection.document_ids,
          user,
        );
        if (error) return error;
        if (typeof body.name === "string") collection.name = body.name.trim();
        if (Array.isArray(body.document_ids)) collection.document_ids = body.document_ids;
        collection.updated_at = new Date().toISOString();
        return json<Collection>(toCollection(collection, user));
      });
    }),

    http.delete("/api/collections/:id", ({ request, params }) =>
      withRole(request, (_role, user) => {
        const collection = findOwnCollection(params.id, user);
        if (!collection) return collectionNotFound();
        collections.splice(collections.indexOf(collection), 1);
        // Documents and conversations stay. Those conversations now search all documents.
        for (const conversation of conversations) {
          if (conversation.collection_id === collection.id) conversation.collection_id = null;
        }
        return new Response(null, { status: 204 });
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
      return withRole(request, (_role, user) => {
        const conversation = findConversation(params.id);
        if (!conversation) return conversationNotFound();
        const scope = findOwnCollection(conversation.collection_id, user);
        if (scope && toCollection(scope, user).ready_document_count === 0) {
          return errorResponse(409, "no_ready_documents", "This collection has no ready documents.");
        }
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
