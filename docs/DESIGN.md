# UI Design — Finance Visual Document RAG Assistant

Design decisions for the web interface. The visual prototype lives in FigCraft (`VisaulRAG.figcraft`, kept outside this repo); this file is the written source of truth so the frontend can be built without opening it.

Scope: Prototype 1 (English annual reports and financial statements), **light theme only**, responsive from phone to desktop. Prototype quality, not production polish. The final system must support English questions about Khmer PDFs and Khmer questions about English PDFs; Khmer interface translation has not been decided.

**Collections:** collection cards on the New chat screen, and sidebar chats grouped by collection in place of Recent. Chat stays home (principle 2). See [COLLECTIONS_PLAN.md](COLLECTIONS_PLAN.md).

## 1. Principles

1. **Clean and minimal.** Neutral black/white/gray, no accent color, thin borders instead of shadows, lots of whitespace.
2. **Chat is home.** Everything else is secondary and one click away.
3. **Show where answers come from.** Every answer has citation chips; clicking one opens the source page with the cited area highlighted.
4. **Be honest about gaps.** If the documents don't cover a question, say so calmly. It is a normal result, not an error.
5. **Nothing leaves the company network.** No CDN fonts, icons, or scripts at runtime. Bundle Inter locally.

## 2. Design tokens

### Color

| Token | Value | Use |
| :---- | :---- | :---- |
| `ink` | `#111111` | Primary text, primary buttons, selected state |
| `ink-soft` | `#404040` | Secondary text |
| `muted` | `#6B6B6B` | Descriptions, labels, metadata, dates (5.3:1 on white) |
| `faint` | `#6B6B6B` | Same value as `muted`, kept as a separate token name; was `#8A8A8A`, which failed contrast |
| `placeholder` | `#767676` | Input placeholder (4.5:1 on white); was `#9A9A9A` |
| `border` | `#E5E5E5` | Dividers, card and input borders |
| `border-strong` | `#DADADA` | Input and secondary-button borders |
| `bg` | `#FFFFFF` | Main surface |
| `bg-sidebar` | `#F7F7F7` | Sidebar |
| `bg-panel` | `#FAFAFA` | Source panel, notices |
| `bg-selected` | `#EBEBEB` | Selected sidebar item |
| `bg-bubble` | `#F2F2F2` | User message bubble |
| `highlight` | `#FFD84D` at 33% fill, `#E5B800` border | Cited area on the page image (the only non-neutral color) |
| `scrim` | `#000000` at 35% | Behind dialogs |

Destructive actions stay black for now; revisit if the team wants a red.

### Typography

Font: **Inter** (bundled). Use weights 400 and 600 only (a 500 weight is not available in the prototype font set).

| Role | Size / line | Weight |
| :--- | :---------- | :----- |
| Greeting title | 26 | 600 |
| Dialog title | 17 | 600 |
| Brand, panel title | 14–16 | 600 |
| Answer text | 15 / 24 | 400 |
| Body, input, table cell | 13–14 | 400 |
| Table header, section label | 12 | 600, `faint` |
| Chip, metadata | 12 | 400/600 |

### Spacing, shape

- Spacing steps: 4, 8, 12, 16, 20, 24, 28, 32, 48.
- Radius: buttons and sidebar items 6–8, cards 10–12, input 16, chips 15 (pill), bubbles 14, dialogs 14.
- Borders: 1px `border`. Selected option card: 2px `ink`.
- Shadows: none.

## 3. Layout

Designed at 1440×900 and adapted to smaller screens. See [Screen sizes](#screen-sizes).

```
┌───────────┬──────────────────────────────┬────────────┐
│ Sidebar   │ Main                         │ Source     │
│ 260       │ fills                        │ panel 380  │
└───────────┴──────────────────────────────┴────────────┘
```

- **Sidebar (260):** brand · New chat · Recent conversations · (spacer) · nav (Chat, Documents, Admin for admins) · user name, role, sign out.
- **Main:** header (56) with page title; content; composer pinned to the bottom (Chat only).
- **Chat content:** single centered column, 680 wide.
- **Source panel (380):** shown only on Chat, only after a citation is clicked. Contains document name, page number and visibility, the page image with highlight, and "Open full document".
- **Documents content:** full-width table with 28 padding.

### Screen sizes

| Part | Phone (under 640) | Tablet (640 to 1023) | Desktop (1024 and up) |
| :--- | :---- | :----- | :------ |
| Sidebar | Drawer over the page, closed by default | Same as phone | Beside the page. It can collapse, and the browser remembers the choice |
| Source panel | Covers the whole screen | 380 wide over the chat, with a scrim | Same as tablet until 1280, then beside the chat |
| Documents and Admin | Each row is a card | Table when the content is wide enough | Table when the content is wide enough, so it also adapts when the sidebar opens |
| Document viewer | No thumbnails. Page controls on their own row | Thumbnails from 768 | Thumbnails |
| Collection cards | 1 column | 2 columns, then 3 from 768 | 3 columns |

- Tap targets are at least 40 high below 1024.
- Controls revealed by hover, such as `⋯` and **+** in the sidebar, are always visible on touch screens.
- Inputs use 16px text on phones, so focusing one doesn't zoom the page.

## 4. Components

| Component | Notes |
| :-------- | :---- |
| Button primary | `ink` fill, white text, radius 8, height 32–36 |
| Button secondary | white, `border-strong` border |
| Sidebar item | 34 high, radius 6; selected = `bg-selected`; active nav = `ink` fill with white text |
| Conversation item | Sidebar item with a `⋯` menu shown on hover and keyboard focus; the menu contains Delete |
| Message bubble (user) | right aligned, `bg-bubble`, radius 14 |
| Answer | plain text, no bubble, citation chips underneath |
| Citation chip | pill, "1  File.pdf · p.4"; active = `ink` fill; unavailable (deleted document) = muted, not clickable |
| Composer input | 56 high, radius 16, send button 34 round `ink` |
| Not-covered notice | `bg-panel` card with title and one sentence, followed by 3 closest-document cards (name, stored summary, visibility) |
| Document row | name, visibility, status, pages, uploaded; status dot ● ready, ○ processing with stage and progress; admins also see owner |
| Dialog | white, radius 14, 24 padding, over `scrim` |
| Option card | Private / Shared choice; disabled state at 55% opacity with the reason |
| Greeting scope line | small pill: "Searching N shared documents and M of yours" |

## 5. Screens and states

| Screen | Required states |
| :----- | :-------------- |
| **Chat** | new/empty · streaming · answer with citations · source panel open (page, figure/table crop, scanned page) · not-covered · backend or model unavailable · citation to deleted document · delete conversation confirm |
| **Documents** | list · empty · processing with progress · failed with retry · search and shared/private filter · row actions menu · upload dialog · delete confirm · admin view of all documents |
| **Document viewer** | page image, thumbnails or next/previous, page number, back to list |
| **Admin** (admin only) | read-only users and roles list, note that changes are made in Keycloak · loading · empty · error |
| **Auth** | redirect to Keycloak (no form of ours) · session expired · no access / no role |

### Mock sign-in during development

Until Keycloak is connected, the frontend uses mock sign-in and sign-up screens with demo accounts for each role. They exist only in development builds, never check or save passwords, and are removed when real sign-in is built. The final product still has no sign-in form of ours and no self sign-up ([PLAN.md](PLAN.md)).

### Not yet in the prototype

These came from checking the prototype against [PLAN.md](PLAN.md). They need frames before the team review:

- Conversation item menu and delete conversation confirm.
- "My documents" and "All documents" switch, owner column, error details, and other users' private rows in Documents - Admin.

## 6. Role rules the UI must show

| Role | Documents | Chat |
| :--- | :-------- | :--- |
| employee | Upload and delete own private documents; Shared option disabled with "Needs the editor role"; delete disabled with its reason on shared rows | Own conversations only; can delete them |
| editor | Same, plus upload and delete shared documents; update a shared document by deleting it and uploading the new version | Same |
| admin | Same as editor, plus the Admin page in the nav and the status, errors, and owner of all documents; another user's private row shows status only, with no open, delete, or retry actions | Same |

Prototype frames for these rules: Documents - Employee (shared row locked: disabled actions button with the tooltip "Only editors and admins can delete shared documents"), Documents - Filter, menu, failed (employee's own private row menu), Documents - Editor (shared row menu with Delete), Documents - Admin (Admin nav active, shared row menu), and Admin - Not allowed (an employee opening the Admin page).

The UI hides or disables by role for clarity only. The backend enforces access (see [AGENTS.md](../AGENTS.md) §3).

## 7. Content and tone

- Short, plain sentences. No emoji.
- Not-covered: "Your documents don't cover this." Never imply the system knows the answer from outside the documents.
- Delete document warning must state that citations to the deleted document will show as unavailable ([PLAN.md](PLAN.md)).
- Delete conversation warning must state that its messages are removed and uploaded documents are not affected ([PLAN.md](PLAN.md)).
- Citations come from backend metadata (document + page), never from model text. The chip shows what the backend returns.
- Finance answers may find figures, explain evidence, compare figures or periods, and calculate from cited values. Calculations show their inputs, units, and period. Do not present financial advice or forecasts.
- In the final bilingual system, answer in the question's language even when the source PDF is in the other language.

## 8. Accessibility and behavior

- Keyboard: Enter sends, Shift+Enter newline, Esc closes dialogs and the source panel.
- Visible focus ring on every interactive element. Text contrast was checked on 31 Oct 2026 and the grays were darkened to pass WCAG AA (4.5:1) on white and the sidebar; gray text on the selected sidebar item `#EBEBEB` is about 4.4:1, so keep selected items in `ink`.
- Every async view has loading, empty, and error states (TanStack Query).
- Processing status is polled on the Documents page.

### Motion

Motion explains what changed. It stays quick and subtle, and comes from tokens in `frontend/src/styles/index.css`.

- **Timing:** things appear in 140 to 240ms and leave faster, in 100 to 180ms.
- **What moves:** dialogs and menus scale and fade, the drawer and source panel slide, the desktop sidebar and chat groups change size, and pages fade.
- **Hover and selection:** colors ease over 120ms.
- **Reduced motion:** the system's reduced motion setting turns all of this off.
- **Answer waiting and delivery:** show the waiting state while the complete answer and citations are validated. SSE `start` and keep-alive pings do not display answer text. Append answer fragments only after backend validation and persistence, without an added word-by-word animation. Never briefly show unvalidated text before replacing it with not-covered.

## 9. Recorded viewer decision

- **Viewer technology:** the backend owner selected rendered page images on 11 November 2026 for both the source panel and full-document page viewer. Reuse the PNG image endpoint and metadata-based citation highlights in [API_CONTRACT.md](API_CONTRACT.md) §4; react-pdf is not required for Prototype 1. Page images do not provide selectable PDF text or native PDF text search. Final frontend-owner review of this interface remains pending.

## 10. Out of scope

Dark theme, answer feedback (thumbs), suggested questions, role editing inside our app, a separate replace-document action. Khmer interface translation is an open decision, separate from the required bilingual question answering.
