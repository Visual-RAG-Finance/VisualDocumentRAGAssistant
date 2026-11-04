# Frontend

React + TypeScript + Vite, styled with Tailwind CSS + shadcn/ui. See [docs/TECH_STACK.md](../docs/TECH_STACK.md), [docs/DESIGN.md](../docs/DESIGN.md), and [docs/API_CONTRACT.md](../docs/API_CONTRACT.md).

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm run test
npm run build      # type check, then production build in dist/
```

## UI-only stage

This stage builds the interface only, with no backend work. Every API is a placeholder that runs in the browser (`src/mocks/`), so no backend, database, Keycloak, or model is needed.

- All `/api` calls are answered by the placeholders. There is no proxy to a backend, and an API without a placeholder returns `501`.
- Placeholder data is sample data. It resets when the page reloads.
- Placeholders follow the shapes in [docs/API_CONTRACT.md](../docs/API_CONTRACT.md), so the real backend can replace them later without changing screens.

## Trying chat with the mock API

These are UI-only demonstration triggers. They do not test the agreed Finance scope of annual reports and financial statements, figure lookup, explanation, comparison, calculations, or bilingual questions.

Mock answers depend on the question:

- Mentions "leave": an answer with citations.
- Mentions "safety" or "incident": an answer citing a figure.
- Mentions "invoice": an answer citing a scanned page.
- Mentions "fail": the model fails after a partial answer. Try again then gives the not-covered response.
- Anything else: the not-covered response.

## Trying collections with the placeholder API

Collections are built on placeholders. They are still a proposal until the team agrees ([docs/COLLECTIONS_PLAN.md](../docs/COLLECTIONS_PLAN.md)).

- On New chat, select **HR questions** and ask about "leave" for an answer from the collection.
- Ask the same collection about "safety" to see the not-covered response and **Search all documents**.
- Chats appear under their collection in the sidebar.
- On Documents, use **Add to collection** in a row's menu. Documents are never copied, only linked.

## Trying documents with the placeholder API

Uploaded files are not stored or read, and they don't change chat answers. Processing is simulated over about 12 seconds.

- A file name containing "fail" ends in the failed state. Retry then succeeds.
- Deleting a document turns its citations in sample chats into removed citations.
- Sign in as Dara Sok (admin) to see "All documents", including another user's private files.

## Sign-in is mock only

Sign-in and sign-up are development stand-ins until Keycloak is connected. Use any password, or pick a demo account for each role. Passwords are never saved. New accounts are employees and are saved only in your browser.

Production builds show a "not set up" message instead of the app, because they have no placeholders or sign-in to use. See [docs/DESIGN.md](../docs/DESIGN.md) section 5.

## Layout of `src/`

- `auth/`: mock sign-in, session state, and route guards.
- `lib/`: small shared helpers.
- `components/`: `ui/` (shadcn/ui) and `layout/` (app shell).
- `pages/`: one component per screen.
- `services/`: API client and TanStack Query hooks.
- `mocks/`: MSW handlers for development and tests. They are left out of the production build.
- `types/`: API types from the contract.
- `styles/`: design tokens from DESIGN.md.

## Screen sizes

The app works from phone to desktop. See [docs/DESIGN.md](../docs/DESIGN.md) section 3.

- Use Tailwind screen variants for page layout, and container variants (`@4xl:`) for content that must react to the sidebar opening or closing.
- Use `touch:` to show anything that otherwise appears only on hover.

## Rules

- Nothing loads from outside the company network: no CDN fonts, icons, or scripts.
- Use design tokens only. The default Tailwind colors and shadows are removed on purpose.
- Every async view has loading, empty, and error states.
