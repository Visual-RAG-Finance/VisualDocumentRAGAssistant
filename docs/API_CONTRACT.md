# API Contract — Frontend and Backend

**Status:** Draft. In the current UI-only stage, none of these endpoints exist in the backend: the frontend uses browser placeholders with these shapes (`frontend/src/mocks/`). The frontend and backend owners must agree this contract before the backend is built. Open items are in [§9](#9-open-items).

**Scope:** Prototype 1 answers English questions about annual reports and financial statements, including figure lookup, explanation, comparison, and calculation from cited values. The final system must also answer English questions about Khmer PDFs and Khmer questions about English PDFs, in the question's language. Financial advice and forecasts are out of scope. The existing browser placeholders are UI examples, not Finance acceptance tests.

This is the agreement between the React app and FastAPI. Screens are defined in [DESIGN.md](DESIGN.md), and access rules in [PLAN.md](PLAN.md) and [AGENTS.md](../AGENTS.md). Any change to this contract is made in the same pull request as the code that needs it.

**Collections:** collection endpoints and types are integrated into this contract as specified in [COLLECTIONS_PLAN.md](COLLECTIONS_PLAN.md) §5 and [DATABASE.md](diagrams/DATABASE.md).

## 1. Conventions

- All paths start with `/api`. Request and response bodies are JSON unless stated otherwise.
- Every endpoint except `GET /api/config` requires `Authorization: Bearer <access token>`.
- IDs are opaque strings. Timestamps are ISO 8601 in UTC, such as `2026-10-28T09:30:00Z`.
- Lists return `{ "items": [...], "total": 0 }` and accept `limit` (default 50, maximum 100) and `offset` (default 0).
- Fields shown as `T | null` are always present and may be `null`.

### Errors

Errors use this body, except FastAPI's standard `422` validation response:

```json
{ "code": "document_not_found", "message": "Document not found." }
```

| Status | Meaning | What the UI does |
| :---- | :---- | :---- |
| 401 | Token is missing, invalid, or expired | Tries a token refresh, then shows Session expired |
| 403 | Role does not allow the action; `no_role` if the user has no role | Shows the matching message, or No access for `no_role` |
| 404 | Does not exist **or the user may not access it** | Shows a not-found state |
| 409 | Action does not fit the current state | Refreshes the data and shows the message |
| 413 / 415 | Upload is too large / is not a PDF | Shows the message in the upload dialog |
| 422 | Invalid input | Shows the error beside the field |
| 503 | Model or a required service is unavailable | Shows the Chat - Error state |

Another user's private document or conversation returns `404`, not `403`, so a response never confirms that it exists.

## 2. Shared types

```ts
type Role = "employee" | "editor" | "admin";
type Visibility = "shared" | "private";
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
  evidence_status: "grounded" | "not_covered" | null;  // null on user messages
  citations: Citation[];
  closest_documents: ClosestDocument[];  // Empty unless not_covered
  created_at: string;
}

interface ConversationSummary {
  id: string;
  title: string | null;         // null until the first question is sent
  updated_at: string;
}
```

Rules:

- **Citations come from metadata.** The backend builds every `Citation` from a retrieved chunk. No field is parsed from model text.
- **`can_*` flags come from the backend.** The UI uses them to show or hide actions, so role rules are not written twice. The backend still checks the role on every action.

## 3. Session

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

Creates or updates the local user row on first sign-in. A user without a role gets `200` with `role: null`, so the No access screen can show their email. Every other endpoint returns `403 no_role` for that user.

```json
{ "id": "u1", "display_name": "Sophea Chan", "email": "sophea.chan@company.com", "role": "employee" }
```

The role always comes from the verified token. If a token has several roles, the highest applies: admin, then editor, then employee.

### `GET /api/scope`

Counts for the greeting line, using ready documents only and the same access filter as retrieval.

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

Returns `Document` items, newest first.

- `accessible` returns shared documents and the user's own private documents.
- `all` adds `owner` and includes other users' private documents with `can_open`, `can_delete`, and `can_retry` set to `false`.

The Documents page polls this endpoint every 3 seconds while any row is `uploaded` or `processing`.

### `POST /api/documents`

`multipart/form-data` with `file` (PDF) and `visibility`. Returns `201` with a `Document` in status `uploaded`. The handler saves the file and queues the job. It does no parsing.

Errors: `403` if a user without the editor or admin role chooses `shared`, `413`, and `415`.

### `GET /api/documents/{id}`

Returns one `Document`, or `404` if `can_open` would be `false`. Used by the document viewer.

### `DELETE /api/documents/{id}`

Returns `204`. Removes the file, extracted text, embeddings, and page images. Citations to it remain in chat history with `available: false`.

Errors: `403` if the user may see the document but not delete it, and `404` otherwise. It also works while a document is processing: the job must stop without recreating any data.

### `POST /api/documents/{id}/retry`

Returns `202` with the updated `Document`. Errors: `409` unless the status is `failed`.

### `GET /api/documents/{id}/pages/{page_number}/image`

Returns the rendered page as `image/png` with `Cache-Control: private`. `page_number` starts at 1.

Uses the same access rule as retrieval: `visibility = 'shared' OR owner_id = :current_user_id`. An admin gets no exception for other users' private documents. Returns `404` if the page does not exist, has not been rendered, or may not be accessed.

The browser's `<img>` cannot send a Bearer token, so the frontend fetches the image as a blob and displays an object URL. The highlight is drawn over the image from `Citation.bbox`, and the same approach covers figures, tables, and scanned pages.

## 5. Conversations

Conversations are private to their owner, including from admins.

| Endpoint | Result |
| :---- | :---- |
| `GET /api/conversations` | `ConversationSummary` items, most recently updated first |
| `POST /api/conversations` | `201` with a `ConversationSummary` |
| `GET /api/conversations/{id}` | `{ "id", "title", "updated_at", "messages": Message[] }`, oldest message first |
| `DELETE /api/conversations/{id}` | `204`. Removes its messages but no documents |

The backend sets `title` from the first question, cut to 60 characters. The model is not called for titles.

If the last message is from the user, that question has no answer, and the UI shows the Chat - Error state with Try again. This also covers a page reload or a lost connection.

## 6. Asking a question (streaming)

### `POST /api/conversations/{id}/messages`

```json
{ "content": "What was total revenue in 2025?" }
```

`content` is 1 to 4000 characters. The response is `text/event-stream`.

### `POST /api/messages/{id}/retry`

Takes no body and returns the same stream. `{id}` is the unanswered user message, so no duplicate question is created. Returns `409` if it is not the conversation's last message or already has an answer.

### Stream events

| Event | Data | Meaning |
| :---- | :---- | :---- |
| `start` | `{ "user_message_id": "m1" }` | The question is saved |
| `token` | `{ "text": "Revenue in 2025" }` | Next piece of answer text |
| `citations` | `{ "citations": Citation[] }` | Citations that passed the check |
| `not_covered` | `{ "message": "...", "closest_documents": ClosestDocument[] }` | Replace any shown text with the not-covered response |
| `error` | `{ "code": "model_unavailable", "message": "..." }` | Discard partial text and show Chat - Error |
| `done` | `{ "message": Message }` | The final saved answer; replace the streamed text with it |

Allowed orders:

```text
Grounded:     start, token..., citations, done
Not covered:  start, not_covered, done
Blocked late: start, token..., not_covered, done
Failed:       start, token... (optional), error
```

An `event: ping` with empty data is sent every 15 seconds while waiting, and the UI ignores it.

### Backend rules

1. **Save the question first.** Commit it before retrieval and send `start`. This keeps the promise "Your question was saved".
2. **Remove chunk IDs from `token` text.** The model cites chunk IDs, but users never see them.
3. **Hold back `NOT_COVERED`.** Don't send text until it can no longer be the `NOT_COVERED` reply, so that word never appears on screen.
4. **Block an answer with no valid citation.** If the check drops every citation, send `not_covered`, even after tokens were sent. This prevents an uncited answer from being shown as grounded.
5. **Save only finished answers.** After `error` or a lost connection, partial text is discarded and the question stays unanswered.
6. **Errors before `start`** use a normal HTTP response, such as `401`, `404`, or `422`. Once streaming starts, they use the `error` event.

### Frontend rules

- Use `fetch` and read the response stream. `EventSource` cannot send POST requests or a Bearer token.
- If the stream ends without `done` or `error`, refetch the conversation.
- Treat `done` as the final version of the message.

## 7. Admin

### `GET /api/admin/users`

Admin only. Read-only, from the local `users` table, newest sign-in first. People who have never signed in are not listed, and the role shown is the one from their last sign-in. Changes are made through `identity_admin_url`.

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

- One user gets `404` for another user's private document, page image, and conversation.
- An admin gets `404` for another user's private page image, and sees status only with `scope=all`.
- An employee gets `403` when uploading or deleting a shared document.
- A citation to a non-retrieved chunk is dropped, and an answer left with no citations produces `not_covered`.
- A low relevance score and a `NOT_COVERED` reply both produce `not_covered`, and neither sends the word `NOT_COVERED` in a `token`.
- Chunk IDs never appear in `token` text.
- A question stays saved after a model failure, and retrying it creates no duplicate.

## 9. Open items

### Changes this contract needs

These are not yet in [TECH_STACK.md](TECH_STACK.md) §4 and §9. Each needs team agreement, then a documentation update and an Alembic migration or config value.

| Change | Why |
| :---- | :---- |
| `documents.uploaded_at` | The Uploaded column |
| `messages.created_at`, `conversations.updated_at` | Message order and Recent conversations |
| `citations.position` | Stable chip numbers |
| `messages.closest_document_ids` | Reopened chats still show closest documents. Looked up when read, with the access filter, so deleted documents disappear and their summaries are not kept |
| `MAX_UPLOAD_MB` config value | The `413` limit |
| `IDENTITY_ADMIN_URL` config value | The Open Keycloak link |

### Decisions for the team

1. **Page images or react-pdf.** This contract uses page images only, as recommended in [DESIGN.md](DESIGN.md) §9.
2. **Admin users list source.** This contract uses the local `users` table rather than calling Keycloak.
3. **Blocking after tokens were sent.** Rule 4 in §6 means text can appear and then be replaced by the not-covered response. The alternative is to hold the whole answer until it has been checked, which removes the replacement but also removes live streaming.
4. **Upload size limit.** The `MAX_UPLOAD_MB` value is not set yet.
