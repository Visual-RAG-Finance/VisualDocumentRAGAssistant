# Frontend

React + TypeScript + Vite, styled with Tailwind CSS + shadcn/ui. See [docs/TECH_STACK.md](../docs/TECH_STACK.md), [docs/DESIGN.md](../docs/DESIGN.md), and [docs/API_CONTRACT.md](../docs/API_CONTRACT.md).

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm run test
npm run build      # type check, then production build in dist/
```

Development uses a mock API, so no backend is needed. To use the real backend through the `/api` proxy to port 8000, copy `.env.example` to `.env` and set `VITE_API_MOCKING=disabled`.

## Trying chat with the mock API

Mock answers depend on the question:

- Mentions "leave": an answer with citations.
- Mentions "safety" or "incident": an answer citing a figure.
- Mentions "fail": the model fails after a partial answer. Try again then gives the not-covered response.
- Anything else: the not-covered response.

## Sign-in is mock only

Sign-in and sign-up are development stand-ins until Keycloak is connected. Use any password, or pick a demo account for each role. Passwords are never saved. New accounts are employees and are saved only in your browser.

The real backend rejects mock tokens, and production builds show a "not set up" message instead of the app. See [docs/DESIGN.md](../docs/DESIGN.md) section 5.

## Layout of `src/`

- `auth/`: mock sign-in, session state, and route guards.
- `components/`: `ui/` (shadcn/ui) and `layout/` (app shell).
- `pages/`: one component per screen.
- `services/`: API client and TanStack Query hooks.
- `mocks/`: MSW handlers for development and tests. They are left out of the production build.
- `types/`: API types from the contract.
- `styles/`: design tokens from DESIGN.md.

## Rules

- Nothing loads from outside the company network: no CDN fonts, icons, or scripts.
- Use design tokens only. The default Tailwind colors and shadows are removed on purpose.
- Every async view has loading, empty, and error states.
