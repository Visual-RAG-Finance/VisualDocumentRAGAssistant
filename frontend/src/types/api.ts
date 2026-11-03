// Types from docs/API_CONTRACT.md. Change that file first when these change.

export type Role = "employee" | "editor" | "admin";
export type Visibility = "shared" | "private";
export type DocumentStatus = "uploaded" | "processing" | "ready" | "failed";
export type DocumentStage = "parsing" | "ocr" | "figures" | "embedding" | "summary";

export interface ApiList<T> {
  items: T[];
  total: number;
}

export interface PublicConfig {
  oidc_issuer_url: string;
  oidc_client_id: string;
  identity_admin_url: string;
}

export interface Me {
  id: string;
  display_name: string;
  email: string;
  role: Role | null;
}

export interface Scope {
  shared_documents: number;
  private_documents: number;
}

export interface Document {
  id: string;
  filename: string;
  visibility: Visibility;
  status: DocumentStatus;
  stage: DocumentStage | null;
  progress: number | null;
  error: string | null;
  page_count: number | null;
  uploaded_at: string;
  owner: { id: string; display_name: string } | null;
  can_open: boolean;
  can_delete: boolean;
  can_retry: boolean;
}

export interface BoundingBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface Citation {
  position: number;
  available: boolean;
  document_id: string | null;
  document_name: string;
  page_number: number;
  page_count: number | null;
  visibility: Visibility | null;
  kind: "text" | "table" | "figure" | null;
  is_scanned: boolean | null;
  bbox: BoundingBox | null;
}

export interface ClosestDocument {
  id: string;
  filename: string;
  summary: string;
  visibility: Visibility;
}

export interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  evidence_status: "grounded" | "not_covered" | null;
  citations: Citation[];
  closest_documents: ClosestDocument[];
  created_at: string;
}

export interface ConversationSummary {
  id: string;
  title: string | null;
  updated_at: string;
}

export interface Conversation extends ConversationSummary {
  messages: Message[];
}

export interface AdminUser {
  id: string;
  display_name: string;
  email: string;
  role: Role | null;
  last_login_at: string | null;
}

export interface ApiErrorBody {
  code: string;
  message: string;
}
