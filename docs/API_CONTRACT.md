# API Contract — Frontend and Backend

**Status:** The frontend owner approved the contract walkthrough on 12 November 2026. The team approved the document access policy on the same date. See [§9](#9-open-items) for the review record and backend-owner decisions. Only `GET /api/health` is implemented in the backend. The frontend uses browser placeholders (`frontend/src/mocks/`).

**Scope:** Prototype 1 answers English questions about annual reports and financial statements, including figure lookup, explanation, comparison, and calculation from cited values. The final system must also answer English questions about Khmer PDFs and Khmer questions about English PDFs, in the question's language. Financial advice and forecasts are out of scope. The existing browser placeholders are UI examples, not Finance acceptance tests.

This is the agreement between the React app and FastAPI. Screens are defined in [DESIGN.md](DESIGN.md), and access rules in [PLAN.md](PLAN.md) and [AGENTS.md](../AGENTS.md). Any change to this contract is made in the same pull request as the code that needs it.

**Collections:** collection endpoints and types below incorporate the agreed additions in [COLLECTIONS_PLAN.md](COLLECTIONS_PLAN.md) §5 and [DATABASE.md](diagrams/DATABASE.md).

## 1. Conventions

- All paths start with `/api`. Request and response bodies are JSON unless stated otherwise.
- Every endpoint except `GET /api/health` and `GET /api/config` requires `Authorization: Bearer <access token>`.
- IDs are opaque strings. Timestamps are ISO 8601 in UTC, such as `2026-10-28T09:30:00Z`.
- Lists return `{ "items": [...], "total": 0 }` and accept `limit` (default 50, maximum 100) and `offset` (default 0). `total` is the count after access and request filters, before pagination.
- Fields shown as `T | null` are always present and may be `null`.

### Errors

All application HTTP errors use `Content-Type: application/json` and the same two required string fields, including request validation failures (`422`):

```json
{ "code": "document_not_found", "message": "Document not found." }
```

- `code` is a stable lower-case identifier. Clients use it and the HTTP status to choose behavior; they must not branch on the wording of `message`.
- `message` is safe to display. Never return tokens, PDF contents, SQL, stack traces, or internal file paths. Missing and inaccessible resources use the same code and message.
- The backend must normalize FastAPI/Starlette HTTP and request-validation exceptions into this body. FastAPI's default `detail` response is not this contract. This handler work is not implemented by the skeleton; see [FastAPI error handling](https://fastapi.tiangolo.com/tutorial/handling-errors/#override-request-validation-exceptions).
- Return one safe error per request. Field-specific codes map to UI fields (`invalid_name` → `name`, `invalid_documents` → document selection, `invalid_question` → `content`); generic `validation_error` is shown at form level. Do not expose raw validation inputs.

| Status | Meaning | What the UI does |
| :---- | :---- | :---- |
| 400 | Request cannot be parsed, such as malformed multipart data | Shows the safe request error |
| 401 | Token is missing, invalid, or expired | Tries a token refresh, then shows Session expired |
| 403 | Role does not allow the action; `no_role` if the user has no role | Shows the matching message, or No access for `no_role` |
| 404 | Does not exist **or the user may not access it** | Shows a not-found state |
| 405 | HTTP method is not supported for this path | Shows a safe request error |
| 409 | Action does not fit the current state | Refreshes the data and shows the message |
| 413 / 415 | Upload is too large / is not a PDF | Shows the message in the upload dialog |
| 422 | Missing, mistyped, or invalid input | Shows a field error when the code identifies a field; otherwise a form error |
| 500 | Unexpected backend failure | Shows a generic error; never exposes internal details |
| 503 | Model or a required service is unavailable | Shows a safe service error; Chat - Error during answering |

Missing or inaccessible documents return the same `404`. Conversations, messages, and collections are accessible only to their owners, including when the requester is an Admin. Authorization must be checked before returning resource-specific state errors such as `409`.

Stable error codes:

| Status | Codes | Trigger |
| :---- | :---- | :---- |
| 400 | `bad_request` | Unparseable request other than JSON/body validation handled as `422` |
| 401 | `unauthorized` | Missing, invalid, or expired token |
| 403 | `no_role`, `editor_required`, `admin_required`, `document_management_required` | User has no application role, or lacks the role required by the action |
| 404 | `document_not_found`, `conversation_not_found`, `message_not_found`, `collection_not_found`, `not_found` | Missing or inaccessible resource; page-image failures use `document_not_found`; unmatched API paths use `not_found` |
| 405 | `method_not_allowed` | Method is not supported for this path; preserve the framework's `Allow` header |
| 409 | `not_failed` | Document retry requested when status is not `failed` |
| 409 | `already_answered` | Message retry is not for the last unanswered user message |
| 409 | `no_ready_documents` | Selected collection has no ready, accessible documents |
| 409 | `answer_in_progress` | Another answer request is already active in this conversation; reject without saving a new question |
| 413 | `file_too_large` | Upload exceeds the configured limit |
| 415 | `not_a_pdf` | Supplied file is not an accepted PDF |
| 422 | `invalid_name`, `invalid_documents`, `invalid_question` | Collection-name, document-selection, or question validation |
| 422 | `invalid_audience` | The requested audience contains invalid or unavailable employee or group IDs, or includes grants with company-wide visibility |
| 422 | `validation_error` | Other request/body/path/query validation, including malformed JSON |
| 500 | `internal_error` | Unexpected failure, with a generic message |
| 503 | `model_unavailable`, `service_unavailable` | Answer/vision model or another required dependency is unavailable |

For example, an invalid question returns HTTP `422` with:

```json
{ "code": "invalid_question", "message": "Enter 1 to 4000 characters." }
```

`not_covered` is a successful answer outcome, not an HTTP error. Stream failures after HTTP headers have been sent use an SSE `error` event with the same `{ code, message }` fields; the HTTP status remains `200`. The mock-only `501 not_implemented` fallback is not a target API response. Proxy-generated failures may not have this JSON body; the frontend must retain its safe generic fallback.

## 2. Shared types

```ts
type Role = "employee" | "editor" | "admin";
type Visibility = "shared" | "private"; // shared = company-wide; private = restricted

interface DocumentAudience {
  visibility: Visibility;
  user_ids: string[];
  group_ids: string[];
}
type DocumentStatus = "uploaded" | "processing" | "ready" | "failed";

interface Document {
  id: string;
  filename: string;
  visibility: Visibility;
  status: DocumentStatus;
  stage: "parsing" | "ocr" | "figures" | "embedding" | "summary" | null;
  progress: number | null;      // 0 to 100, for the current stage
  error: string | null;         // Short and safe to show; never contains document text
  page_count: number | null;    // null until counted
  uploaded_at: string;
  owner: { id: string; display_name: string } | null;  // Only with scope=all
  can_open: boolean;
  can_delete: boolean;
  can_retry: boolean;
  can_add_to_collection: boolean;
  can_manage_access: boolean;  // Owning Editor or Admin, regardless of processing status
  collection_ids: string[];   // Only this user's collections
}

interface Citation {
  position: number;             // The number shown on the chip, starting at 1
  available: boolean;           // false after the source document is deleted
  document_id: string | null;   // null when unavailable
  document_name: string;
  page_number: number;
  page_count: number | null;    // null when unavailable
  visibility: Visibility | null;  // null when unavailable
  kind: "text" | "table" | "figure" | null;  // null when unavailable
  is_scanned: boolean | null;   // null when unavailable
  bbox: BoundingBox | null;     // null when unavailable or no area is known
}

// Fractions of the page from 0 to 1, measured from the top-left corner.
interface BoundingBox { x0: number; y0: number; x1: number; y1: number }

interface ClosestDocument {
  id: string;
  filename: string;
  summary: string;
  visibility: Visibility;
}

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  evidence_status: "grounded" | "not_covered" | "unavailable" | null;  // unavailable is returned after an access check
  citations: Citation[];
  closest_documents: ClosestDocument[];  // Empty unless not_covered
  created_at: string;
}

interface ConversationSummary {
  id: string;
  title: string | null;         // null until the first question is sent
  collection_id: string | null; // null means All documents
  updated_at: string;
}

interface Collection {
  id: string;
  name: string;               // 1 to 60 characters after trimming
  document_ids: string[];
  document_names: string[];   // Accessible document names, for previews
  document_count: number;     // Accessible documents
  ready_document_count: number;
  updated_at: string;
}
```

Rules:

- **Citations come from metadata.** The backend builds every `Citation` from a retrieved chunk. No field is parsed from model text.
- **`can_*` flags come from the backend.** The UI uses them to show or hide actions, so role rules are not written twice. The backend checks the role and document permissions on every action.

## 3. Session

### `GET /api/health`

Public process-health check. Returns `200` with `{ "status": "ok" }`. It does not check database, Redis, Keycloak, or model readiness.

### `GET /api/config`

Needs no sign-in, because the app needs these values to start sign-in. Serving them at runtime lets each company change them without rebuilding the frontend.

```json
{
  "oidc_issuer_url": "http://localhost:8080/realms/company",
  "oidc_client_id": "rag-assistant",
  "identity_admin_url": "http://localhost:8080/admin/company/console/"
}
```

Must never contain a secret.

### `GET /api/me`

Creates or updates the local user row on first sign-in. A user without a role gets `200` with `role: null`, so the No access screen can show their email. Every other protected endpoint returns `403 no_role` for that user.

```json
{ "id": "u1", "display_name": "Sophea Chan", "email": "sophea.chan@company.com", "role": "employee" }
```

The role always comes from the verified token. If a token has several roles, the highest applies: admin, then editor, then employee.

### `GET /api/scope`

Counts for the greeting line, using ready documents only and the same access filter as retrieval. `shared_documents` counts company-wide documents and `private_documents` counts all accessible restricted documents, including those granted to the user or one of their groups.

```json
{ "shared_documents": 3, "private_documents": 2 }
```

## 4. Documents

### `GET /api/documents`

| Query | Values | Default |
| :---- | :---- | :---- |
| `search` | Text matched against the file name | none |
| `visibility` | `all`, `shared`, `private` | `all` |
| `scope` | `accessible`, `all` (admin only, otherwise `403`) | `accessible` |
| `collection_id` | ID of one of the user's collections | none |

Returns `Document` items, newest first.

- `accessible` returns documents the user may read under the document access rule below. Admins can read all documents.
- `all` is Admin-only and adds `owner`. A document's processing status still determines which actions are available.
- `collection_id` narrows the list to that personal collection, after verifying ownership (`404 collection_not_found` otherwise). It never grants document access. Processing/failed documents remain visible in this management list; readiness filtering applies to answer retrieval.

The Documents page polls this endpoint every 3 seconds while any row is `uploaded` or `processing`.

### Document access

A signed-in user with an app role can read a document if they are an Admin, own it, it is company-wide (`shared`), or it is restricted (`private`) and grants access to the user or one of their verified groups. An Editor can manage only documents they own. An Admin can manage any document. Management covers audience changes, retry, and deletion. Collection membership only narrows search. It grants no document permissions.

Use the current verified Keycloak token for role and group membership. The server maps the token subject to the local user ID and recognizes the configured Keycloak group identifiers. Missing group claims mean an empty group list. Client-supplied role or membership values have no authority.

### `POST /api/documents`

`multipart/form-data` with required `file` (PDF) and `visibility` (`shared` or `private`), plus optional `collection_id`. Validate collection ownership before creating the document; an invalid or inaccessible collection gives `404 collection_not_found` with no upload side effects. Returns `201` with a `Document` in status `uploaded`; when a collection was selected, the response includes that link. The handler saves the file and queues the job. It does no parsing.

Require Editor or Admin for any upload. The uploader is responsible for choosing approved company PDFs. A Normal User receives `403 editor_required` before a document is published or a job is queued. The uploader becomes the owner. A `private` upload starts with empty grants. Manage named grants through the audience endpoint after upload. Other upload errors include `413 file_too_large` and `415 not_a_pdf`.

**File-size limit:** the initial default is **50 MiB = 52,428,800 bytes per PDF**. Keep the existing config name `MAX_UPLOAD_MB`, with default `50` and an explicit conversion of `MAX_UPLOAD_MB * 1024 * 1024` bytes. Despite the config name, the unit is MiB (1,048,576 bytes), not decimal MB. This is a configurable starting limit, not a benchmarked processing-capacity guarantee.

Count actual file bytes, not just client-supplied size metadata. A PDF exactly at the limit passes the size check; one byte over returns `413 file_too_large`. Other PDF and permission checks still apply. Reject oversized uploads before publishing a document or queueing work, and clean up partial upload files. The limit applies to the PDF part, excluding multipart overhead; reverse-proxy request limits must allow that overhead. A safe error message may state the currently configured limit.

### `GET /api/documents/{id}`

Returns one `Document`, or `404` if `can_open` would be `false`. Used by the document viewer.

### `DELETE /api/documents/{id}`

Returns `204`. Removes the file, extracted text, embeddings, and page images. Citations to it remain in authorized chat history with `available: false`. Retain the source's access record for saved-answer checks.

Errors: `403 document_management_required` if the requester can read the document and lacks management permission. Missing or inaccessible documents return `404 document_not_found`. It also works while a document is processing: the job must stop without recreating any data.

### `POST /api/documents/{id}/retry`

Verify the token and document-management permission before checking status. Returns `202` with the updated `Document` after queueing processing. Errors: `404 document_not_found` for missing/inaccessible documents, `403 document_management_required` when the requester can read the document and lacks management permission, and `409 not_failed` unless status is `failed`.

### `PUT /api/documents/{id}/collections`

Takes `{ "collection_ids": ["col1", "col2"] }` and returns `200` with the updated `Document`. Replaces only this user's collection links; an empty array removes all of this user's links. It does not copy the document or change its owner/visibility. Verify document access and ownership of every named collection before making any changes. Return `404 document_not_found` or `404 collection_not_found` for a missing/inaccessible resource; invalid body shapes return `422 validation_error`.

### `GET /api/documents/{id}/audience` and `PUT /api/documents/{id}/audience`

An owner with the Editor role or an Admin can read or replace the audience. `GET` returns `200` with `DocumentAudience`. `PUT` takes the same shape, replaces the complete audience atomically, and returns `200` with the saved audience. For `shared`, both ID arrays must be empty. For `private`, empty arrays allow only the owner and Admins. Deduplicate IDs and validate them before replacing any grants. Missing or inaccessible documents return `404 document_not_found`. A reader without management permission gets `403 document_management_required`. Invalid audience selections return `422 invalid_audience`.

### `GET /api/document-audience-options`

Editor or Admin only. Return `200` with `{ users: { items: [{ id, display_name, email }], total }, groups: [{ id, name }] }`. User options come from local app users. Apply the standard pagination to users. Group options are the existing Keycloak groups configured for document grants. A Normal User receives `403 editor_required`.

### `GET /api/documents/{id}/pages/{page_number}/image`

Returns the rendered page as `image/png` with `Cache-Control: private, no-store`. `page_number` starts at 1.

**Viewer choice selected by backend owner:** use rendered page images for the source panel and full-document page viewer in Prototype 1. Highlight citations with metadata bounding boxes. The frontend does not need react-pdf or a raw-PDF download endpoint for this viewer. Image pages do not provide selectable PDF text or native PDF text search; RAG question answering remains separate from viewer navigation.

Uses the document access rule above, including access for Admins. Returns `404` if the page does not exist, has not been rendered, or may not be accessed.

The browser's `<img>` cannot send a Bearer token, so the frontend fetches the image as a blob and displays an object URL. The highlight is drawn over the image from `Citation.bbox`, and the same approach covers figures, tables, and scanned pages.

## 5. Conversations

Conversations are private to their owner, including from admins.

| Endpoint | Result |
| :---- | :---- |
| `GET /api/conversations` | `ConversationSummary` items, most recently updated first |
| `POST /api/conversations` | `201` with a `ConversationSummary` |
| `GET /api/conversations/{id}` | `{ "id", "title", "collection_id", "updated_at", "messages": Message[] }`, oldest message first |
| `DELETE /api/conversations/{id}` | `204`. Removes its messages but no documents |

`POST /api/conversations` accepts `{ "collection_id": "col1" }` or an omitted/null collection for All documents. Verify collection ownership before creation (`404 collection_not_found` otherwise). Conversation detail responses also include `collection_id`. A conversation keeps its selected scope; Search all documents creates a separate unscoped conversation.

The backend sets `title` from the first question, cut to 60 characters. The model is not called for titles.

If the last message is from the user, that question has no answer, and the UI shows the Chat - Error state with Try again. For each saved assistant answer, check access to every source used for generation, including evidence inherited from earlier answers. If any source is inaccessible, return the message's ID, role and timestamp with `evidence_status: "unavailable"`, `content: "This answer is unavailable."`, and empty `citations` and `closest_documents` arrays. Keep the question and other authorized messages visible. Exclude hidden answers from future model context. Apply the check again on each read, so a later grant can restore an answer. This also covers a page reload or a lost connection. Return conversation details with `Cache-Control: private, no-store`.

### Collections

Collections are personal, including from Admins. Filter document IDs, names, and counts against current document access whenever returning a collection.

| Endpoint | Request / result |
| :---- | :---- |
| `GET /api/collections` | `200` with `{ "items": Collection[], "total": number }`, most recently updated first |
| `POST /api/collections` | `{ name, document_ids }`; `201` with a `Collection` |
| `GET /api/collections/{id}` | `200` with a `Collection` |
| `PATCH /api/collections/{id}` | `{ name?, document_ids? }`; `200` with the updated `Collection`; omitted fields stay unchanged |
| `DELETE /api/collections/{id}` | `204`, no body; keeps documents and conversations, whose `collection_id` becomes null |

Validate the full request before changing membership. Trim names and require 1 to 60 characters (`422 invalid_name`). Reject missing/inaccessible `document_ids` with `422 invalid_documents` without revealing whether those documents exist. Another user's collection returns `404 collection_not_found`.

## 6. Asking a question (streaming)

### `POST /api/conversations/{id}/messages`

```json
{ "content": "What was total revenue in 2025?" }
```

Trim `content`, then require 1 to 4000 characters (`422 invalid_question`). Verify the token, conversation ownership, and any selected collection ownership before saving the question. A selected collection with no ready, accessible documents returns `409 no_ready_documents` before a stream is opened. Retrieval and closest-document suggestions share the same scope: ready documents allowed by the document access rule, narrowed to the selected collection if any.

### `POST /api/messages/{id}/retry`

Takes no body and returns the same stream. `{id}` is the unanswered user message, so no duplicate question is created. Repeat token, conversation ownership, selected-collection ownership, and ready-document checks before opening the stream. Missing/inaccessible messages return `404 message_not_found`, an inaccessible selected collection returns `404 collection_not_found`, and a selected collection with no ready, accessible documents returns `409 no_ready_documents`. Return `409 already_answered` if this is not the conversation's last unanswered user message.

**Per-conversation admission rule (selected by backend owner):** both send and retry allow only one active answer request per conversation. After authorization, check and reserve this state atomically on the server before saving a new question or starting a retry. A competing request from another tab, device, or backend process returns JSON `409 answer_in_progress` before opening SSE, without saving another question or starting duplicate generation. Release the reservation when the original request finishes or is stopped; a dropped browser connection must not leave a permanent lock. Different conversations can be handled independently. A browser-only flag is insufficient. The backend coordination mechanism belongs to implementation, not this contract.

### HTTP and wire format

- Check authorization, input, and request-state errors before sending HTTP headers. Those failures return a non-`200` JSON error body from §1, with no SSE events.
- A stream opens with HTTP `200`, `Content-Type: text/event-stream; charset=utf-8`, and `Cache-Control: no-cache`. Flush `start` and keep-alive events promptly. The backend intentionally buffers model output for validation; the reverse proxy must not add further buffering to events released by the backend.
- The first application event is `start`, emitted only after the user question is committed. Retry emits `start` with the existing user-message ID. If saving fails, return a normal HTTP error before opening the stream.
- Every application event contains an `event:` line, a `data:` line holding one JSON object, and a terminating blank line. Server output uses LF line endings and UTF-8; newlines inside JSON strings must be escaped. Clients must handle complete events split across arbitrary network chunks and standard SSE line endings. See the [SSE specification](https://html.spec.whatwg.org/multipage/server-sent-events.html#parsing-an-event-stream).
- A `token` event is a display-text fragment from the fully validated, persisted answer, not a live model token. Concatenate its `text` without inserting spaces. Before validation completes, only `start`, keep-alive `ping`, or a terminal `error` may be sent; no answer text or citations are exposed. The UI shows its waiting state during generation and validation. This choice delays first answer text; `token` events deliver an already approved answer rather than showing it being generated.
- This contract does not define replay IDs or automatic reconnection. Do not repeat a question POST automatically after a lost connection; refetch the conversation first, then use the message retry endpoint when the saved question remains unanswered.

Example of a stream that starts successfully and then fails (each event ends with a blank line):

```text
event: start
data: {"user_message_id":"m1"}

event: ping
data:

event: error
data: {"code":"model_unavailable","message":"The answer service is unavailable."}

```

### Stream events

| Event | Data | Meaning |
| :---- | :---- | :---- |
| `start` | `{ "user_message_id": "m1" }` | The question is saved |
| `token` | `{ "text": "Revenue in 2025" }` | Next piece of the fully validated, persisted answer |
| `citations` | `{ "citations": Citation[] }` | Citations that passed the check |
| `not_covered` | `{ "message": "...", "closest_documents": ClosestDocument[] }` | Saved not-covered outcome; no answer tokens precede it |
| `error` | `{ "code": "model_unavailable", "message": "..." }` | Discard partial text and show Chat - Error |
| `done` | `{ "message": Message }` | Terminal success. Replace any delivery fragments with the authorized view of the saved assistant message |

Allowed orders:

```text
Grounded:     start, token*, citations, done
Not covered:  start, not_covered, done
Unavailable:  start, done (saved answer hidden after source access changes)
Failed:       start, zero or more nonterminal events, error
```

`token*` means zero or more validated text fragments. `start` occurs exactly once. `token` and `not_covered` are mutually exclusive paths: rejecting the buffered answer never results in replacing already shown answer text. After `citations` or `not_covered`, only `done` or `error` may follow. A generation, validation, or persistence failure emits no answer text. A later delivery failure can occur after a complete answer is saved; refetch to resolve its state. `done` and `error` are mutually exclusive terminal events: close the stream after either, with no further events. EOF without either means the client must refetch to discover the saved state.

For a grounded outcome, `citations` contains at least one validated citation, and `done.message.evidence_status` is `grounded`. For a not-covered outcome, `done.message.evidence_status` is `not_covered`, `citations` is empty, and `closest_documents` contains at most three documents from the same scope (possibly none). Persist the complete assistant message and all source IDs supplied for generation, including inherited evidence, before releasing `token`, `citations`, or `not_covered`. Recheck access before delivery. If a source has become inaccessible, deliver the unavailable message in `done` with no answer fragments or citations. `done.message` is the authoritative version.

All delivery events come from that same saved message: when `token` events are sent, their concatenated text equals `done.message.content`; `citations.data.citations` has the same ordered values as `done.message.citations`. For not-covered, the notice's `message` equals `done.message.content` and its ordered `closest_documents` equals `done.message.closest_documents`. No rewriting or renumbering occurs at `done`.

While waiting after `start`, send `event: ping` with an empty `data:` line and a blank-line terminator every 15 seconds. Pings may occur between nonterminal application events and are ignored by the UI; they do not signal success or failure. Unknown event names are ignored. A malformed known event or unexpected EOF is a stream failure, not a completed answer.

### Backend rules

1. **Save the question first.** Commit it before retrieval and send `start`. This keeps the promise "Your question was saved".
2. **Buffer the complete model output.** Generate privately, remove internal chunk IDs from display text, check for `NOT_COVERED`, and validate citations before exposing any answer text.
3. **Never expose `NOT_COVERED`.** Convert it into the saved not-covered outcome, then send `not_covered` and `done` without answer tokens.
4. **Block an answer with no valid citation.** If the check drops every citation, use the not-covered path before delivering text. Otherwise persist the complete validated answer and metadata-built citations, then deliver its text fragments, citations, and `done`.
5. **Save only finished answers.** After a generation error, discard partial text and leave the saved question unanswered. A lost connection does not prove rollback: a complete answer may have committed before `done` reached the browser. Refetching the conversation resolves that uncertainty; never save partial text as an assistant message.
6. **Errors before opening the stream** use a normal HTTP response, such as `401`, `404`, or `422`. Once HTTP `200` streaming headers are sent, use the `error` event; an HTTP status cannot then be changed to `503`.

### Frontend rules

- Use `fetch` and read the response stream. `EventSource` cannot send POST requests or a Bearer token.
- If the stream ends without `done` or `error`, refetch the conversation.
- Treat `done` as the final version of the message.
- Discard incomplete delivery text and citations on `error`, then refetch. Do not treat either `citations` or `not_covered` alone as completion.
- Show a waiting state until validated content arrives. The approved policy does not show unvalidated model text; existing UI support for replacing streamed text is not permission for the backend to emit it.

## 7. Admin

### `GET /api/admin/users`

Admin only. **Source selected by backend owner:** the local `users` table, newest application sign-in first. This is a read-only list of people who have signed into this app, not a directory of every Keycloak account. `last_login_at` records application sign-in, not general activity; label it "Last signed in" in the UI. Displayed profile/role values are last-known sign-in data and may lag changes in Keycloak. Authorization always reads the current verified token, never the cached `users.role` column. Keycloak remains responsible for accounts and roles; changes are made through `identity_admin_url`. This list does not require a Keycloak Admin API integration.

```json
{
  "items": [
    {
      "id": "u1",
      "display_name": "Sophea Chan",
      "email": "sophea.chan@company.com",
      "role": "employee",
      "last_login_at": "2026-11-03T02:15:00Z"
    }
  ],
  "total": 1
}
```

## 8. Required backend tests

In addition to the tests required by [AGENTS.md](../AGENTS.md) §5:

- A user without a matching grant gets `404` for a restricted document and its pages. Admins can access all documents and pages. Another user's conversation remains inaccessible to every role.
- Only Editor and Admin can upload, including restricted uploads. Test Editor ownership, Admin overrides, and rejection of audience changes by other readers.
- Test direct grants, group grants, revocation, and role checks for lists, page images, both retrieval branches, and closest-document suggestions. Reject an invalid audience replacement without changing existing grants.
- Revocation hides affected history and excludes its evidence from model context. Cover an uncited source and an answer that inherited evidence from a previous turn.
- A citation to a non-retrieved chunk is dropped, and an answer left with no citations produces `not_covered`.
- A low relevance score and a `NOT_COVERED` reply both produce `not_covered`, and neither sends the word `NOT_COVERED` in a `token`.
- Chunk IDs never appear in `token` text.
- A question stays saved after a model failure, and retrying it creates no duplicate.
- Request validation and HTTP exceptions use `{ code, message }`, including `422`; missing/inaccessible resources are indistinguishable.
- Collection ownership and ready/access/collection filters apply to both retrieval branches and closest-document suggestions.
- SSE events survive arbitrary byte/chunk boundaries, UTF-8 splits, and CRLF splits, and are delimited by a blank line.
- HTTP errors occur before streaming headers; failures after opening use a terminal `error` event while HTTP remains `200`.
- `done` follows persistence; an EOF or disconnect around commit is resolved by refetching without automatically resending the original question.
- No `token` or `citations` is sent before complete answer validation and persistence. Low relevance, `NOT_COVERED`, and zero valid citations produce `not_covered` without any answer tokens.
- Concurrent sends/retries in one conversation return `409 answer_in_progress` without an extra saved question; different conversations are independent. Retry repeats current ownership and ready-document checks.
- Delivery text, citation order, and closest-document payloads match the final saved `done.message`.
- At the default limit, the size check permits 52,428,800 PDF bytes and rejects 52,428,801 with `413 file_too_large`, no published document/job, and no leftover partial upload. Configuration changes the threshold.
- Admin users come from the local table and exclude never-signed-in accounts; cached role values never authorize a request.

## 9. Open items

### Implementation follow-up

The detailed [database design](diagrams/DATABASE.md) already specifies the timestamp, citation-position, and closest-document-ID fields below; the summary in [TECH_STACK.md](TECH_STACK.md) is less complete. They still require backend models and an initial Alembic migration. Missing config values and error/stream handling must also be implemented before their endpoints meet this contract.

| Change | Why |
| :---- | :---- |
| `documents.uploaded_at` | The Uploaded column |
| `messages.created_at`, `conversations.updated_at` | Message order and Recent conversations |
| `citations.position` | Stable chip numbers |
| `messages.closest_document_ids` | Reopened chats still show closest documents. Looked up when read, with the access filter, so deleted documents disappear and their summaries are not kept |
| `MAX_UPLOAD_MB` config value | Default `50`, measured in MiB; `413` above 52,428,800 PDF bytes. Not yet present in backend settings or `.env.example` |
| `IDENTITY_ADMIN_URL` config value | The Open Keycloak link |
| Configured document groups | Keycloak group identifiers and labels for the audience picker and verified membership checks |
| Normalized HTTP/validation errors | The selected `{ code, message }` body is not FastAPI's default |
| Streaming HTTP headers and terminal-event handling | The backend has no SSE endpoint yet |

Current frontend/mock gaps: the mock viewer returns SVG while this contract requires PNG; `assertOk` cannot interpret FastAPI's raw `detail` validation body; the stream parser does not validate event payload shapes and its CRLF normalization can fail when `\r` and `\n` arrive in separate chunks. The stream hook relies on connection close/refetch after an `error` event. The mock failure path sends text before an error, and mock success delivery does not model the new buffer/validate/persist gate. The Admin page currently labels `last_login_at` as "Last active"; the agreed meaning is application sign-in. The mock's 50 MiB threshold matches the selected default but is not connected to backend configuration. The current mocks still use the previous upload and document access rules. Align the frontend types, mocks, and tests when implementing the approved audience model.

### Owner review

The frontend owner approved the contract walkthrough on 12 November 2026, as reported by the backend owner.

| Item | Status |
| :---- | :---- |
| Consistent `{ code, message }`, including `422` | Selected by backend owner on 10 November 2026 |
| Wait for full answer/citation validation before text delivery | Selected by backend owner; model output is buffered and the final message is persisted before delivery |
| One active answer request per conversation, including retries | Selected by backend owner; competing requests return `409 answer_in_progress` |
| Rendered page-image viewer | Selected by backend owner on 11 November 2026 |
| Initial upload limit | Selected by backend owner on 11 November 2026: configurable 50 MiB per PDF |
| Admin users list source | Selected by backend owner on 11 November 2026: local app users; Keycloak still manages accounts/roles |
| Endpoint/type and status-code tables | Covered by the approved walkthrough |
| SSE payloads, framing, ordering, completion, and recovery | Covered by the approved walkthrough |
| Document access policy | Team approved on 12 November 2026 |

### Recorded backend-owner decisions

1. **Page images — selected.** Use the PNG page-image endpoint in §4 for Prototype 1, matching [DESIGN.md](DESIGN.md) §9.
2. **Admin users list — selected.** Read from the local `users` table; only app users appear. Keep account and role management in Keycloak and authorize from verified tokens.
3. **Answer delivery — selected.** Buffer the complete answer and validate its citations before showing text. Keep SSE `start` and pings during the wait, then deliver only validated, persisted content. Live display of model generation and late not-covered replacement are not part of the approved policy.
4. **Upload size limit — selected.** Start with `MAX_UPLOAD_MB=50`, explicitly measured in MiB, and count actual PDF bytes as specified in §4. Revisit the configurable value after testing representative financial reports.
5. **Concurrent questions in one conversation — selected.** Apply the single-active-request rule and `409 answer_in_progress` in §6 on the server; the frontend's one-at-a-time UI is not a server guarantee.

For implementation handoff, check the audience picker and unavailable history state alongside the error-code mapping, waiting and delivery states, stream recovery, page images, and `409 answer_in_progress`. Verify endpoint payloads, status codes, and the upload-size boundary during implementation.
