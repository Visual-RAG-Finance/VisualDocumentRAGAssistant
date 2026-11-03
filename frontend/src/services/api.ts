import { getAccessToken } from "@/auth/mockAuth";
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
  Scope,
  Visibility,
} from "@/types/api";

export interface CollectionInput {
  name: string;
  document_ids: string[];
}

export interface DocumentFilters {
  search: string;
  visibility: Visibility | "all";
  scope: "accessible" | "all";
  collectionId?: string;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

let onUnauthorized: (() => void) | null = null;

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  onUnauthorized = handler;
}

export function authHeaders(): Record<string, string> {
  const token = getAccessToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function assertOk(response: Response): Promise<void> {
  if (response.ok) return;
  if (response.status === 401) onUnauthorized?.();
  const body = (await response.json().catch(() => null)) as ApiErrorBody | null;
  throw new ApiError(
    response.status,
    body?.code ?? "unknown_error",
    body?.message ?? "Something went wrong.",
  );
}

async function request(path: string, method = "GET"): Promise<Response> {
  const response = await fetch(path, { method, headers: authHeaders() });
  await assertOk(response);
  return response;
}

async function getJson<T>(path: string, method = "GET"): Promise<T> {
  return (await (await request(path, method)).json()) as T;
}

async function sendJson<T>(path: string, method: string, body: unknown): Promise<T> {
  const response = await fetch(path, {
    method,
    headers: { ...authHeaders(), "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  await assertOk(response);
  return (await response.json()) as T;
}

export const api = {
  getConfig: () => getJson<PublicConfig>("/api/config"),
  getMe: () => getJson<Me>("/api/me"),
  getAdminUsers: () => getJson<ApiList<AdminUser>>("/api/admin/users"),
  getScope: () => getJson<Scope>("/api/scope"),
  getConversations: () => getJson<ApiList<ConversationSummary>>("/api/conversations"),
  getConversation: (id: string) => getJson<Conversation>(`/api/conversations/${id}`),
  createConversation: (collectionId: string | null) =>
    sendJson<ConversationSummary>("/api/conversations", "POST", { collection_id: collectionId }),
  getCollections: () => getJson<ApiList<Collection>>("/api/collections"),
  getCollection: (id: string) => getJson<Collection>(`/api/collections/${id}`),
  createCollection: (input: CollectionInput) =>
    sendJson<Collection>("/api/collections", "POST", input),
  updateCollection: (id: string, input: CollectionInput) =>
    sendJson<Collection>(`/api/collections/${id}`, "PATCH", input),
  deleteCollection: async (id: string) => {
    await request(`/api/collections/${id}`, "DELETE");
  },
  getDocuments: (filters: DocumentFilters) => {
    const params = new URLSearchParams({
      visibility: filters.visibility,
      scope: filters.scope,
    });
    if (filters.search) params.set("search", filters.search);
    if (filters.collectionId) params.set("collection_id", filters.collectionId);
    return getJson<ApiList<Document>>(`/api/documents?${params}`);
  },
  getDocument: (id: string) => getJson<Document>(`/api/documents/${id}`),
  setDocumentCollections: (id: string, collectionIds: string[]) =>
    sendJson<Document>(`/api/documents/${id}/collections`, "PUT", {
      collection_ids: collectionIds,
    }),
  uploadDocument: async (file: File, visibility: Visibility, collectionId: string | null) => {
    const body = new FormData();
    body.set("file", file);
    body.set("visibility", visibility);
    if (collectionId) body.set("collection_id", collectionId);
    const response = await fetch("/api/documents", {
      method: "POST",
      headers: authHeaders(),
      body,
    });
    await assertOk(response);
    return (await response.json()) as Document;
  },
  deleteDocument: async (id: string) => {
    await request(`/api/documents/${id}`, "DELETE");
  },
  retryDocument: (id: string) => getJson<Document>(`/api/documents/${id}/retry`, "POST"),
  getPageImage: async (documentId: string, pageNumber: number) => {
    const path = `/api/documents/${documentId}/pages/${pageNumber}/image`;
    return (await request(path)).blob();
  },
  deleteConversation: async (id: string) => {
    await request(`/api/conversations/${id}`, "DELETE");
  },
};
