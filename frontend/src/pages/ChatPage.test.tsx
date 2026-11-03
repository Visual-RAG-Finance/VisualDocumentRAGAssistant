import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it } from "vitest";

import { App } from "@/App";
import { sseResponse } from "@/mocks/chat";
import { renderApp, setupMockApi, signInAs } from "@/test/utils";
import type { Message } from "@/types/api";

const { useHandlers } = setupMockApi();

const messagesPath = "/api/conversations/:id/messages";

beforeEach(() => signInAs("employee"));

async function ask(question: string) {
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText("Ask about your documents"), `${question}{Enter}`);
}

function renderChat(route = "/chat") {
  renderApp(<App />, route);
}

describe("asking a question", () => {
  it("streams an answer and shows its citation chips", async () => {
    useHandlers();
    renderChat();

    await ask("How much annual leave do I get?");

    expect(await screen.findByText(/New employees receive 15 days/)).toBeInTheDocument();
    expect(
      screen.getByText("How much annual leave do I get?", { selector: "p" }),
    ).toBeInTheDocument();
    const sources = await screen.findByRole("list", { name: "Sources" });
    expect(within(sources).getByText(/HR_Policy_2026\.pdf\s+·\s+p\.4/)).toBeInTheDocument();
    expect(within(sources).getByText(/Employee_Handbook\.pdf\s+·\s+p\.12/)).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: "How much annual leave do I get?" })).toBeVisible();
  });

  it("shows the answer once when it finishes", async () => {
    useHandlers();
    renderChat();

    await ask("How much annual leave do I get?");

    await screen.findByRole("list", { name: "Sources" });
    // The composer stays disabled until the answer is finished, then only the empty draft blocks it.
    await userEvent.type(screen.getByLabelText("Ask about your documents"), "next");
    await waitFor(() => expect(screen.getByLabelText("Send")).toBeEnabled());
    expect(screen.getAllByText(/New employees receive 15 days/)).toHaveLength(1);
    expect(screen.getAllByText("How much annual leave do I get?", { selector: "p" })).toHaveLength(1);
  });

  it("shows the question once when a page load returns it before the stream confirms it", async () => {
    const question = "Is this shown twice?";
    useHandlers(
      http.get("/api/conversations/c1", () =>
        HttpResponse.json({
          id: "c1",
          title: "Leave",
          updated_at: "2026-11-03T02:15:00Z",
          messages: [
            {
              id: "m70",
              role: "user",
              content: question,
              evidence_status: null,
              citations: [],
              closest_documents: [],
              created_at: "2026-11-03T02:15:00Z",
            },
          ],
        }),
      ),
      http.post(messagesPath, () =>
        sseResponse(
          [
            { event: "start", data: { user_message_id: "m70" } },
            { event: "token", data: { text: "Only one question" } },
          ],
          0,
        ),
      ),
    );
    renderChat("/chat/c1");
    await screen.findByText(question, { selector: "p" });

    await ask(question);

    await screen.findByRole("button", { name: "Try again" });
    expect(screen.getAllByText(question, { selector: "p" })).toHaveLength(1);
  });

  it("adds a line with Shift+Enter instead of sending", async () => {
    useHandlers();
    renderChat();
    const user = userEvent.setup();
    const input = await screen.findByLabelText("Ask about your documents");

    await user.type(input, "First line{Shift>}{Enter}{/Shift}second line");

    expect(input).toHaveValue("First line\nsecond line");
    expect(screen.getByRole("heading", { name: "New chat" })).toBeInTheDocument();
  });

  it("gives the question back if it couldn't be sent", async () => {
    useHandlers(
      http.post(messagesPath, () =>
        HttpResponse.json({ code: "unavailable", message: "Down." }, { status: 503 }),
      ),
    );
    renderChat("/chat/c1");

    await ask("Is this lost?");

    expect(await screen.findByRole("alert")).toHaveTextContent("Your question wasn't sent.");
    expect(screen.getByLabelText("Ask about your documents")).toHaveValue("Is this lost?");
  });
});

describe("not-covered response", () => {
  it("shows the notice and closest documents, with no citations", async () => {
    useHandlers();
    renderChat();

    await ask("What is the weather today?");

    expect(await screen.findByText("Your documents don't cover this")).toBeInTheDocument();
    expect(screen.getByText("Closest documents")).toBeInTheDocument();
    expect(screen.getByText("Vendor_Invoices_Scan.pdf")).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Sources" })).not.toBeInTheDocument();
  });

  it("replaces text already shown when an answer is blocked late", async () => {
    const notCovered: Message = {
      id: "m51",
      role: "assistant",
      content: "Not covered.",
      evidence_status: "not_covered",
      citations: [],
      closest_documents: [
        { id: "d1", filename: "HR_Policy_2026.pdf", summary: "Policies.", visibility: "shared" },
      ],
      created_at: "2026-11-03T02:15:00Z",
    };
    const conversation = { id: "c1", title: "Leave", updated_at: notCovered.created_at };
    let answered = false;
    useHandlers(
      http.post(messagesPath, () => {
        answered = true;
        return sseResponse(
          [
            { event: "start", data: { user_message_id: "m50" } },
            { event: "token", data: { text: "An uncited guess" } },
            {
              event: "not_covered",
              data: {
                message: notCovered.content,
                closest_documents: notCovered.closest_documents,
              },
            },
            { event: "done", data: { message: notCovered } },
          ],
          0,
        );
      }),
      http.get("/api/conversations/c1", () =>
        HttpResponse.json({ ...conversation, messages: answered ? [notCovered] : [] }),
      ),
    );
    renderChat("/chat/c1");

    await ask("Blocked question");

    expect(await screen.findByText("Not covered.")).toBeInTheDocument();
    expect(screen.queryByText("An uncited guess")).not.toBeInTheDocument();
  });

  it("shows a saved not-covered answer when reopening a chat", async () => {
    useHandlers();
    renderChat("/chat/c3");

    expect(await screen.findByText("Your documents don't cover this")).toBeInTheDocument();
    expect(screen.getByText("HR_Policy_2026.pdf")).toBeInTheDocument();
  });
});

describe("failed answers", () => {
  it("discards partial text, keeps the question, and retries without a duplicate", async () => {
    useHandlers();
    renderChat();
    const question = "Please fail on this";

    await ask(question);

    expect(await screen.findByText("The assistant isn't available right now")).toBeInTheDocument();
    expect(screen.queryByText(/This partial answer/)).not.toBeInTheDocument();
    expect(screen.getByText(question, { selector: "p" })).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByText("Your documents don't cover this")).toBeInTheDocument();
    expect(screen.queryByText("The assistant isn't available right now")).not.toBeInTheDocument();
    expect(screen.getAllByText(question, { selector: "p" })).toHaveLength(1);
  });

  it("offers Try again when the stream ends without finishing", async () => {
    let questionSaved = false;
    useHandlers(
      http.post(messagesPath, () => {
        questionSaved = true;
        return sseResponse(
          [
            { event: "start", data: { user_message_id: "m60" } },
            { event: "token", data: { text: "Cut off" } },
          ],
          0,
        );
      }),
      http.get("/api/conversations/c1", () =>
        HttpResponse.json({
          id: "c1",
          title: "Leave policy questions",
          updated_at: "2026-11-03T02:15:00Z",
          messages: questionSaved
            ? [
                {
                  id: "m60",
                  role: "user",
                  content: "Cut off question",
                  evidence_status: null,
                  citations: [],
                  closest_documents: [],
                  created_at: "2026-11-03T02:15:00Z",
                },
              ]
            : [],
        }),
      ),
    );
    renderChat("/chat/c1");

    await ask("Cut off question");

    expect(await screen.findByRole("button", { name: "Try again" })).toBeInTheDocument();
    expect(screen.queryByText("Cut off")).not.toBeInTheDocument();
  });

  it("shows Try again when reopening a question with no answer", async () => {
    useHandlers();
    renderChat("/chat/c4");

    expect(await screen.findByText("The assistant isn't available right now")).toBeInTheDocument();
  });
});

describe("citation chips", () => {
  it("marks a figure citation", async () => {
    useHandlers();
    renderChat("/chat/c2");

    expect(await screen.findByText(/Q3_Safety_Audit\.pdf\s+·\s+p\.11\s+·\s+Figure/)).toBeVisible();
  });

  it("shows a citation to a deleted document as removed, with a note", async () => {
    useHandlers();
    renderChat("/chat/c5");

    expect(await screen.findByText(/Employee_Handbook\.pdf\s+·\s+removed/)).toBeInTheDocument();
    expect(
      screen.getByText("Employee_Handbook.pdf was deleted, so source 2 is no longer available."),
    ).toBeInTheDocument();
  });
});

describe("opening conversations", () => {
  it("shows a message for a conversation that doesn't exist", async () => {
    useHandlers();
    renderChat("/chat/missing");

    expect(
      await screen.findByText("This conversation doesn't exist or was deleted."),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText("Ask about your documents")).not.toBeInTheDocument();
  });
});

describe("deleting a conversation", () => {
  async function openDeleteDialog() {
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("button", { name: "Options for Leave policy questions" }),
    );
    await user.click(await screen.findByRole("menuitem", { name: "Delete" }));
    return user;
  }

  it("removes it after confirming and returns to a new chat", async () => {
    useHandlers();
    renderChat("/chat/c1");

    const user = await openDeleteDialog();
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("Your uploaded documents are not affected.");
    await user.click(within(dialog).getByRole("button", { name: "Delete" }));

    await waitFor(() =>
      expect(screen.queryByRole("link", { name: "Leave policy questions" })).not.toBeInTheDocument(),
    );
    expect(await screen.findByRole("heading", { name: "New chat" })).toBeInTheDocument();
  });

  it("keeps it when cancelled", async () => {
    useHandlers();
    renderChat("/chat/c2");

    const user = await openDeleteDialog();
    await user.click(await screen.findByRole("button", { name: "Cancel" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Leave policy questions" })).toBeInTheDocument();
  });

  it("shows an error if deleting fails", async () => {
    useHandlers(
      http.delete("/api/conversations/:id", () =>
        HttpResponse.json({ code: "unavailable", message: "Down." }, { status: 503 }),
      ),
    );
    renderChat("/chat/c2");

    const user = await openDeleteDialog();
    await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Delete" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't delete");
    // The open dialog hides the page from the accessibility tree, hence hidden: true.
    expect(
      screen.getByRole("link", { name: "Leave policy questions", hidden: true }),
    ).toBeInTheDocument();
  });
});
