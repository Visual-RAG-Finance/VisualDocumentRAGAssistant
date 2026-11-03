import { getAccessToken } from "@/auth/mockAuth";
import type {
  ApiErrorBody,
  ApiList,
  Conversation,
  ConversationSummary,
  Me,
  Scope,
} from "@/types/api";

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

export const api = {
  getMe: () => getJson<Me>("/api/me"),
  getScope: () => getJson<Scope>("/api/scope"),
  getConversations: () => getJson<ApiList<ConversationSummary>>("/api/conversations"),
  getConversation: (id: string) => getJson<Conversation>(`/api/conversations/${id}`),
  createConversation: () => getJson<ConversationSummary>("/api/conversations", "POST"),
  deleteConversation: async (id: string) => {
    await request(`/api/conversations/${id}`, "DELETE");
  },
};
