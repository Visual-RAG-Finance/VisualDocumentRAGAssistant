# UI Progress Report

**Date:** 3 November 2026
**Scope:** Planning the web interface and building its first three steps.

## Summary

The frontend now runs against a mock API. A user can sign in with a mock account, ask a question, watch the answer stream in, and see citation chips, not-covered responses, and error states.

There is no real backend or Keycloak connection yet. Chips are not clickable until Step 4, and only the first documentation commit (`479a216`) is in Git. Everything else in this report is uncommitted.

## Build progress

| Step | Work | Status |
| :--- | :--- | :----- |
| 0 | API contract and documentation updates | Draft done, needs team agreement |
| 1 | Foundation: scaffold, tokens, routes, app shell, mock API | Done |
| 2 | Sign-in and roles | Done as **mock only** |
| 3 | Chat: streaming, citation chips, composer | Done |
| 4 | Source panel and document viewer | Not started |
| 5 | Documents page | Not started |
| 6 | Remaining honest states | Partly done in Step 3 |
| 7 | Admin users list and remaining tests | Partly done: admin access check and role tests exist |

## What was done

### Planning and documentation

- Reviewed the FigCraft prototype's design notes and file data, the project documents, and the backend, then wrote the UI build plan.
- Created [DESIGN.md](DESIGN.md) from the prototype's design file as the written UI source of truth.
- Created [API_CONTRACT.md](API_CONTRACT.md), a draft of the REST and streaming API between the frontend and backend.
- Added both documents to the source-of-truth table in [AGENTS.md](../AGENTS.md).

These gaps between the prototype and [PLAN.md](PLAN.md) were resolved:

| Gap | Resolution | Files |
| :-- | :--------- | :---- |
| No way to delete a conversation | Added a menu and confirm dialog | `DESIGN.md`, frontend |
| No replace action for shared documents | Removed the right; editors delete and re-upload | `PLAN.md`, `DESIGN.md`, `TECH_STACK.md` |
| Admins could not see all documents' status | Admins see status, errors, and owner for all documents. For other users' private documents, they cannot open, search, or delete them | `PLAN.md`, `DESIGN.md` |
| Processing progress had nowhere to be stored | Added processing stage and progress to the document data | `PLAN.md`, `TECH_STACK.md`, `DESIGN.md` |
| Page images or react-pdf | Recorded as an open team decision | `DESIGN.md`, `API_CONTRACT.md` |

### Step 1: Foundation

- Set up React, strict TypeScript, Vite, Tailwind CSS, and the shadcn/ui configuration in `frontend/`.
- Added the design tokens and removed Tailwind's default colors and shadows, so screens can only use approved values.
- Bundled the Inter font locally. The browser check found no requests outside localhost.
- Built the routes, app shell, sidebar, and new chat greeting.
- Added a mock API with MSW, a development-only tool, using the prototype's sample data.

### Step 2: Mock sign-in and roles

The project owner decided that login and sign-up stay mock only for now, so no Keycloak realm was created.

- Added sign-in and sign-up screens, with demo accounts for employee, editor, admin, and no role.
- Added the Session expired, No access, and Admin access required screens, plus role-aware navigation.
- Passwords are never checked or saved.
- Cached data is cleared when the user changes, so one user's data can't appear for the next.
- Production builds show "Sign-in is not set up in this build" instead of the app, so a fake login can't be deployed by accident.

### Step 3: Chat

- Added a composer: Enter sends, Shift+Enter adds a line, and a question that can't be sent returns to the input.
- Added word-by-word streaming using `fetch`, because `EventSource` can't send a POST request or a Bearer token.
- Added citation chips, including figure, table, scanned, and removed citations.
- Added the not-covered response with closest documents, plus the assistant unavailable state with Try again.
- Added delete conversation.

## Testing

| Check | Result |
| :---- | :----- |
| Type check (`tsc`) | Pass |
| Production build | Pass |
| Vitest tests | 40 of 40 pass |
| Browser: streaming, chips, removed citation, not-covered, fail then retry, mock sign-in and sign-up, session expired | Worked |

Not checked in the browser because the browser pane stopped responding to clicks, so these are covered by tests only:

- The delete conversation menu and dialog.
- Pressing Enter to send.
- The No access screen.
- An employee being blocked from the Admin page.

The new screens have also not been compared with the rendered prototype frames, because the FigCraft connection failed. Layout values came from the prototype's file data, and only some screens were visually checked in screenshots.

### Bugs found and fixed

- Deleting the open conversation did not return to New chat, because the sidebar could not see which conversation was open.
- A page load overlapping a new question could add the same message twice. The mock also saved answers too early. Both are fixed, and a test covers the overlap.

## Dependencies added

| Package | Why |
| :------ | :-- |
| React, React Router, TanStack Query, Tailwind CSS, Vite, TypeScript | Already chosen in [TECH_STACK.md](TECH_STACK.md) |
| `class-variance-authority`, `clsx`, `tailwind-merge` | Standard shadcn/ui helpers for component styling |
| `@radix-ui/react-dialog`, `@radix-ui/react-dropdown-menu` | What shadcn/ui uses for dialogs and menus |
| `@fontsource/inter` | Bundles the font locally, as [DESIGN.md](DESIGN.md) requires |
| `msw` (development only) | Mock API, including streaming, without changing components later |
| Vitest, Testing Library, jsdom (development only) | Frontend tests |

## Team decisions needed

1. **Sign-up:** [PLAN.md](PLAN.md) says there is no public self sign-up. The mock sign-up is recorded as a development stand-in. Real sign-up in the final product would require changing the plan.
2. **Page viewer:** use page images only and drop react-pdf (recommended).
3. **Admin users list:** read from the local `users` table rather than Keycloak (recommended).
4. **Answers blocked after streaming starts:** let the not-covered response replace text already shown (recommended), or hold the whole answer until it has been checked.
5. **Upload limit:** choose a value for `MAX_UPLOAD_MB`.
6. **Mock tool:** confirm MSW as a development-only dependency (recommended, already in use).
7. **API contract additions:** approve the new database fields and config values listed in [API_CONTRACT.md](API_CONTRACT.md) §9.
8. **Prototype and design differences:** the frontend follows [DESIGN.md](DESIGN.md) where the "Recent" label and header line differ from the prototype. Confirm or change this.
9. **Linting:** ESLint is not set up because it is not in [TECH_STACK.md](TECH_STACK.md). Decide whether to add it.

## Known limitations

- **Mock data:** every mock user sees the same documents and conversations, so this does not demonstrate private document separation. That must be enforced and tested in the backend.
- **Mock persistence:** new and deleted conversations reset when the page reloads.
- **Running the app:** until real sign-in is connected, the app only runs with `npm run dev`, including for demos.
- **Leaving a chat mid-answer:** this stops the answer. The question stays saved and shows Try again, and the real backend must handle that disconnect the same way.
- **Answer formatting:** answers show as plain text, so any Markdown from the real model would appear as raw characters.
- **Prototype:** the conversation menu, delete conversation confirm, and admin all-documents view have no frames yet. The team review in the prototype's `REVIEW.md` has also not happened.

## Next steps

1. Commit the current work.
2. Build Step 4: clickable chips, the source panel, and the document viewer.
3. Build Step 5: the Documents page.
4. Agree the API contract with the backend owner, so real endpoints can replace the mocks.
5. Connect Keycloak and replace the mock sign-in before any production build.

## How to run it

```bash
cd frontend
npm install
npm run dev
npm run test
```

The frontend [README](../frontend/README.md) lists the questions that trigger each mock answer.
