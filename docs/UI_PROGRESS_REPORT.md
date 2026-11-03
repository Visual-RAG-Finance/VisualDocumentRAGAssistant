# UI Progress Report

**Date:** 3 November 2026
**Scope:** The web interface, built as a UI-only stage on placeholder APIs.
**Latest code commit:** `77de29b`

## Summary

All planned UI steps are built. In development, a user can sign in with a mock account, ask questions, watch answers stream in, open cited pages, manage documents, and view the admin users list.

**This stage is UI only.** There is no backend, database, Keycloak, or model behind the screens. Every API is a placeholder in the browser, and the backend has not changed since project setup. So this shows how the product will look and behave, not that document processing or answering works.

The UI is built but not signed off. It has not been compared with the rendered prototype frames, and the team review has not happened.

## Build progress

| Step | Work | Status |
| :--- | :--- | :----- |
| 0 | API contract and documentation updates | Draft done; backend owner reviews it when backend work starts |
| 1 | Foundation: scaffold, tokens, routes, app shell, mock API | Done |
| 2 | Sign-in and roles | Done as **mock only** |
| 3 | Chat: streaming, citation chips, composer | Done on placeholders |
| 4 | Source panel and document viewer | Done on placeholders |
| 5 | Documents page | Done on placeholders |
| 6 | Check of every state in [DESIGN.md](DESIGN.md) §5 | Done; 3 gaps found and fixed |
| 7 | Admin users list and tests | Done on placeholders |

Collections, added after these steps, are built on placeholders as a proposal. They have no prototype frames and no team agreement yet. See [COLLECTIONS_PLAN.md](COLLECTIONS_PLAN.md).

## What was built

### Chat

- Composer: Enter sends, Shift+Enter adds a line, and a question that can't be sent returns to the input.
- Answers stream word by word and show citation chips.
- Not-covered response with the closest documents.
- Assistant unavailable state with Try again, without creating a duplicate question.
- Removed citations for deleted documents.
- Delete conversation, with a menu and confirm dialog.

### Source panel and document viewer

- Clicking a chip opens the cited page with the source area highlighted. The open source is kept in the URL.
- Figure, table, and scanned page labels.
- The panel closes with the × button or Esc.
- The viewer has thumbnails, previous and next buttons, and the highlight on the cited page.

### Documents

- Search, plus All, Shared, and Private filters.
- Upload by dragging or browsing, with Private as the default.
- Simulated processing with stage and progress, updated every 3 seconds.
- Failed state with the error and Retry.
- Row menu, and a delete warning about citations.
- Employees see shared rows locked. Editors and admins can delete shared documents.
- Admins can switch to All documents, with an Owner column.

### Admin, sign-in, and access

- Read-only users list with a note that roles are managed in Keycloak.
- Mock sign-in and sign-up, with demo accounts for employee, editor, admin, and no role. Passwords are never checked or saved.
- Session expired, No access, and Admin access required screens.
- Cached data is cleared when the user changes.

### Foundation

- React, strict TypeScript, Vite, Tailwind CSS, and the shadcn/ui setup.
- Design tokens from [DESIGN.md](DESIGN.md), with Tailwind's default colors and shadows removed.
- Inter is bundled locally. Browser checks found no requests outside localhost.

## How the UI-only stage is enforced

- There is no proxy to a backend, and the setting that allowed real API calls was removed.
- Placeholders in `frontend/src/mocks/` answer all `/api` calls. An API without a placeholder returns `501` inside the browser.
- `backend/`, `deploy/`, `docker-compose.yml`, and the root `.env.example` have no changes since project setup.
- Production builds show "Sign-in is not set up in this build" instead of the app, so a fake sign-in can't be deployed by accident.

Placeholders follow the shapes in [API_CONTRACT.md](API_CONTRACT.md), so the real backend can replace them later without changing the screens.

## Documentation changes

- Created [DESIGN.md](DESIGN.md) as the written UI source of truth, and [API_CONTRACT.md](API_CONTRACT.md) as the draft API.
- Updated [PLAN.md](PLAN.md) and [TECH_STACK.md](TECH_STACK.md): replacing a shared document is now delete and re-upload, admins see the status of all documents, and documents keep a processing stage and progress.
- Added delete conversation and the admin view to the design.

## Testing

| Check | Result |
| :---- | :----- |
| Type check (`tsc`) | Pass |
| Production build | Pass |
| Vitest tests | 99 of 99 pass, in 8 files |
| Browser console during the checks | No errors after fixes |
| Outside network requests | None found |

### Checked in the browser at 1440×900

- Sign in, sign up, sign-out, and session expired.
- No access and Admin access required.
- Streaming answers, chips, not-covered, and fail then retry.
- Scanned and figure source panels, and the document viewer.
- Documents list, upload through to Ready, the admin view, the row menu, and the delete warning.
- A deleted document's citation showing as removed.
- Admin users list.

### Covered by automated tests only

- Delete conversation menu and dialog.
- Pressing Enter to send.
- Closing the source panel with × or Esc.
- Search and filters on the Documents page.
- Retry on a failed document.
- Empty and error states.

### Not checked

- **Comparison with the prototype:** the FigCraft connection failed. Layout values came from the prototype's file data, and screens were only checked in screenshots.
- **Keyboard use and focus rings:** not checked by hand, so [DESIGN.md](DESIGN.md) §8 is not fully confirmed.
- **Real integration:** nothing has run against a real backend, Keycloak, or model.

### Bugs found and fixed

- Deleting the open conversation didn't return to New chat.
- A page load overlapping a new question could add the same message twice.
- A failed thumbnail put a button inside another button.
- The document viewer had no Try again after a load error.
- A conversation that doesn't exist still showed the question box.

## Dependencies added

| Package | Why |
| :------ | :-- |
| React, React Router, TanStack Query, Tailwind CSS, Vite, TypeScript | Already chosen in [TECH_STACK.md](TECH_STACK.md) |
| `class-variance-authority`, `clsx`, `tailwind-merge` | Standard shadcn/ui helpers for component styling |
| `@radix-ui/react-dialog`, `@radix-ui/react-dropdown-menu` | What shadcn/ui uses for dialogs and menus |
| `@fontsource/inter` | Bundles the font locally, as [DESIGN.md](DESIGN.md) requires |
| `msw` (development only) | Placeholder APIs, including streaming |
| Vitest, Testing Library, jsdom (development only) | Frontend tests |

## Team decisions needed

### For the UI now

1. **Admin view of private files:** admins can see other users' private file names, owners, and errors. File names can be sensitive. Confirm this, or mask the names.
2. **Page viewer:** the UI uses page images, as recommended. If the team chooses react-pdf instead, the viewer and page image component need rework.
3. **Prototype and design differences:** the frontend follows [DESIGN.md](DESIGN.md) where the "Recent" label and header line differ from the prototype. Confirm or change this.
4. **Locked shared rows:** following the prototype, employees can't use the `⋯` menu on shared rows, but can still open those documents by clicking the name. Confirm this.
5. **Demo build:** decide whether demos can use `npm run dev`, or whether a separate demo build is needed.
6. **Linting:** ESLint is not set up because it is not in [TECH_STACK.md](TECH_STACK.md). Decide whether to add it.

### For when backend work starts

7. **Sign-up:** [PLAN.md](PLAN.md) says there is no public self sign-up, so the mock sign-up is only a development stand-in. Real sign-up would require changing the plan.
8. **Admin users list source:** read from the local `users` table rather than Keycloak (recommended).
9. **Answers blocked after streaming starts:** let the not-covered response replace text already shown (recommended), or hold the whole answer until it has been checked.
10. **Upload limit:** choose a value for `MAX_UPLOAD_MB`. The placeholder uses 50 MB.
11. **API contract additions:** approve the database fields and config values in [API_CONTRACT.md](API_CONTRACT.md) §9.

## Known limitations

These come from the placeholder stage:

- Uploaded files are not stored or read, and don't change chat answers. Every uploaded file shows the same 12 sample pages.
- Chat answers are canned responses chosen by words in the question.
- Conversations, uploads, and deletes reset when the page reloads. Signed-up accounts stay in that browser.
- Sample conversations are the same for every mock user, so this doesn't demonstrate private conversations. Access rules must be enforced and tested in the backend.
- The Open Keycloak link goes to an address where nothing is running yet.
- The app only runs with `npm run dev`.

These are behaviors to revisit:

- Leaving a chat mid-answer stops the answer. The question stays saved and shows Try again, and the real backend must handle that disconnect the same way.
- Answers show as plain text, so any Markdown from a real model would appear as raw characters.
- The highlight is not part of the URL, so a copied viewer link opens the right page without it.

## Next steps

1. Reconnect FigCraft or export the frames as PNGs, and compare each screen with the prototype.
2. Check keyboard use and focus rings by hand.
3. Add the missing prototype frames: the conversation menu, delete conversation confirm, and admin all-documents view.
4. Run the team review in the prototype's `REVIEW.md`, and settle the UI decisions above.
5. Decide whether to keep document collections and the grouped sidebar in [COLLECTIONS_PLAN.md](COLLECTIONS_PLAN.md), which is built ahead of team agreement.
6. Agree [API_CONTRACT.md](API_CONTRACT.md) with the backend owner before backend work starts.

## How to run it

```bash
cd frontend
npm install
npm run dev
npm run test
```

The frontend [README](../frontend/README.md) lists the questions and file names that trigger each placeholder state.
