# Collections Plan

**Status:** Agreed. Integrated into the core architecture, data model ([TECH_STACK.md](TECH_STACK.md) §4, [DATABASE.md](diagrams/DATABASE.md)), and API contract ([API_CONTRACT.md](API_CONTRACT.md)). Included in the initial database schema from day one (no retrofit migration needed).

**In one sentence:** the New chat screen lets users ask straight away across all their documents, or first choose a personal collection of documents to search in.

## 1. Why

Every question currently searches all the documents a user can access, so nobody can say "only answer from these files." Collections add that focus. Answers can draw on fewer, more relevant documents, and it is clearer what is being searched.

Employees often don't know which file holds an answer, so choosing a collection must stay optional. That is why **All documents** is always the first card.

## 2. Decisions

| Topic | Decision | Reason |
| :---- | :------- | :----- |
| Name | "Collections" | Plain, and doesn't copy another product's term |
| Default | All documents card, always first and not deletable | Keeps today's company-wide search one click away |
| Ownership | Personal: only the creator can see or use a collection | [PLAN.md](PLAN.md) keeps conversations and collections personal |
| Contents | Any documents the user can already access | A collection is only a filter, so it never grants access |
| Admins | No access to other users' collections | Same privacy as conversations |
| Deleting a collection | Keeps its documents and conversations. Those conversations then search all documents | History is kept until the user deletes it ([PLAN.md](PLAN.md)) |
| Storage | One copy of each document. Collections only link to it | Avoids processing a file twice, keeps citations consistent, and keeps the access rule in one place |
| Deleting a document | Removes it from every collection, and the warning says so | Same deletion rules as today |
| Removing from a collection | Removes only the link, and the document stays | A collection is not a document's home |
| Start screen | Sign-in and New chat open one screen, with the question box first and collection cards below | Choosing is optional, so asking takes no extra steps. A separate Home page was built first and replaced because it added a step before every question |
| Sidebar | Chats are grouped by collection, in collapsible groups | Shows which documents each chat searched |
| Scope after a chat starts | Fixed. Changing it means starting a new chat | A chat's answers came from that scope, so moving it would make its history misleading |
| Style | Same light, neutral design as the rest of the app | [DESIGN.md](DESIGN.md) §1. Cards use no emoji or accent colors |

### Not included

- Sharing a collection with other people.
- A separate Home page before chat.
- Document cards on the start screen, because this doesn't scale to hundreds of documents or support questions across several files.
- Generated collection names, icons, or summaries.

## 3. Access rule

A collection narrows the authorized document set. Use the [SQL access relation](diagrams/DATABASE.md#access-control--collection-scoping) before applying collection membership:

```sql
JOIN accessible_document_ids a ON a.id = d.id
WHERE d.status = 'ready'
  AND d.id IN (SELECT document_id FROM collection_documents WHERE collection_id = :collection_id)
```

The access rule runs on every query, so a document in a collection is never returned to someone who can't access it.

## 4. Screens

### New chat (`/chat`, or `/chat?collection=<id>` with one selected)

```text
┌───────────┬──────────────────────────────────────────────────┐
│ + New chat│          What would you like to know?            │
│           │  ┌────────────────────────────────────────────┐  │
│ Chats     │  │ Ask about your documents...                │  │
│ ▾ All docs│  │ [ All documents ▾ ]                     ↑  │  │
│   Leave...│  └────────────────────────────────────────────┘  │
│ ▾ HR ques.│  Search in a collection                          │
│   Annual..│  ┌────────────┐ ┌────────────┐ ┌────────────┐    │
│ ▸ Safety 2│  │HR questions│ │Safety      │ │+ New       │    │
│           │  │2 documents │ │audits      │ │  collection│    │
│ Documents │  │HR_Policy.. │ │Q3_Safety.. │ │            │    │
└───────────┴──┴────────────┴─┴────────────┴─┴────────────┴────┘
```

- The question box searches all documents by default.
- Clicking a card selects it, and clicking it again returns to all documents. The scope control in the box does the same.
- Cards show the first document names, with a `⋯` menu on hover for Edit and Delete.

### Documents page

- A Collections column shows which of the user's collections hold each document, and a filter narrows the list to one.
- The row menu has **Add to collection**, including for shared documents, because it only changes the user's own collection.
- Upload can optionally add the new file to a collection.

### Sidebar

- **Chats** replaces Recent. Each group opens and closes, and **+** on a group starts a chat with that scope.
- Every collection is listed. All documents is first, then collections by most recent use, then collections with no chats, which show "No chats yet".
- Each group shows 5 chats, then Show more. The group with the open chat stays open.
- Open and closed groups are remembered in the browser.

### Screens and states

| Screen | Required states |
| :----- | :-------------- |
| **New chat** | No collections · with collections · one selected · collections loading or failed |
| **Create or edit dialog** | Name · document picker with search · no accessible documents · name missing · save failed |
| **Delete collection confirm** | States that documents and conversations are kept, and that those conversations will search all documents |
| **Scoped chat** | Header shows the collection name, or All documents · greeting: "Searching 3 documents in HR questions" |
| **Empty collection** | Composer disabled, with an Add documents action |
| **Collection with no ready documents** | Explains that its documents are still processing or failed |
| **Not covered in a collection** | "This collection doesn't cover this." · closest documents from the collection · Search all documents |
| **Collection missing** | A link to a deleted or inaccessible collection says so, with Start a new chat |
| **After a collection is deleted** | Its conversations stay, and their header shows All documents |

**Search all documents** starts a new All documents conversation with the same question, so the first conversation's scope stays clear.

## 5. API additions

These are additions to [API_CONTRACT.md](API_CONTRACT.md). Another user's collection returns `404`.

```ts
interface Collection {
  id: string;
  name: string;              // 1 to 60 characters
  document_ids: string[];
  document_names: string[];  // For card previews
  document_count: number;    // Documents the user can still access
  ready_document_count: number;
  updated_at: string;
}
```

| Endpoint | Result |
| :------- | :----- |
| `GET /api/collections` | The user's collections, most recently updated first |
| `POST /api/collections` | `{ name, document_ids }`. Returns `201` with a `Collection` |
| `GET /api/collections/{id}` | One `Collection` |
| `PATCH /api/collections/{id}` | `{ name?, document_ids? }`. Returns the updated `Collection` |
| `DELETE /api/collections/{id}` | `204`. Keeps documents and conversations |

Changes to existing endpoints:

- `POST /api/conversations` accepts an optional `{ collection_id }`. Leaving it out means All documents.
- `ConversationSummary` adds `collection_id: string | null`.
- `Document` adds `collection_ids: string[]`, listing only this user's collections, and `can_add_to_collection: boolean`.
- `GET /api/documents` accepts an optional `collection_id`.
- `POST /api/documents` accepts an optional `collection_id`.
- `PUT /api/documents/{id}/collections` takes `{ collection_ids }` and replaces this user's links for that document.
- Asking in a collection with no ready documents returns `409`.
- A `document_ids` entry the user can't access is rejected with `422`, without saying whether that document exists.

## 6. Data model additions

For when backend work starts, through an Alembic migration:

| Table | Fields |
| :---- | :----- |
| `collections` | id, owner_id, name, created_at, updated_at |
| `collection_documents` | collection_id, document_id (both cascade on delete) |
| `conversations` | Add collection_id (nullable, set to NULL when the collection is deleted) |

No document content is copied, so nothing needs re-indexing.

## 7. Build steps

The first steps are UI only, on placeholder APIs, like the rest of this stage.

| Step | Work | Finished when |
| :--- | :--- | :------------ |
| C0 | Team agreement, then update [PLAN.md](PLAN.md), [DESIGN.md](DESIGN.md), [TECH_STACK.md](TECH_STACK.md), and [API_CONTRACT.md](API_CONTRACT.md) | **Done.** Core documentation files updated with finalized collection decisions |
| C1 | Add prototype frames for the screens in §4 | **Not done.** The team can review them |
| C2 | Placeholder APIs and types | Done |
| C3 | Start screen and grouped sidebar | Done |
| C4 | Create, edit, and delete dialogs | Done |
| C5 | Scoped chat and scoped not-covered | Done |
| Later | Backend tables, API, and retrieval filter | Access tests in §8 pass against the real database |

## 8. Required tests

- **Access (backend):** a collection never returns a document the caller cannot read, even if its ID is sent directly or a prior grant was revoked.
- **Access (backend):** retrieval in a collection applies both the access rule and the collection filter.
- **Ownership (UI and backend):** one user gets `404` for another user's collection, including an admin.
- **Grounding:** a question outside the collection gives the not-covered response, even if another document could answer it.
- **Deletion:** deleting a document removes it from collections. Deleting a collection keeps its documents and conversations.

## 9. Risks

- **Built ahead of agreement:** the UI exists before the team has agreed. If the team declines, the cards, dialogs, sidebar groups, and scope handling come out.
- **Time:** M3 needs real retrieval and answering by 16 December 2026, so this should not delay that work.
- **Long chat lists:** the conversation list returns at most 100 chats at a time, so a heavy user's older chats may not appear in their group. The real API may need chats fetched per collection.
- **Wrong collection:** users can get "not covered" because they picked too narrow a scope. Search all documents is the safeguard.
- **Privacy:** a mistake in the filter could expose documents. The access rule stays in the same SQL query, and §8 tests it.

## 10. Questions for the team

1. Do you agree to collections as personal only, with no sharing?
2. Should collections be built before the backend work starts, or after M3?
3. Are chats grouped by collection in the sidebar the right structure, compared with one list by date?
