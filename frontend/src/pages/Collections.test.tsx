import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse, type RequestHandler } from "msw";
import { beforeEach, describe, expect, it } from "vitest";

import { App } from "@/App";
import { api, ApiError } from "@/services/api";
import { renderApp, setupMockApi, signInAs } from "@/test/utils";
import type { ConversationSummary } from "@/types/api";

const { useHandlers } = setupMockApi();

beforeEach(() => signInAs("employee"));

function renderAt(route: string, ...overrides: RequestHandler[]) {
  useHandlers(...overrides);
  renderApp(<App />, route);
}

const collectionCard = (name: RegExp) => screen.findByRole("button", { name, pressed: false });

async function ask(question: string) {
  await userEvent.type(
    await screen.findByLabelText("Ask about your documents"),
    `${question}{Enter}`,
  );
}

async function openCardMenu(name: string, item: "Edit" | "Delete") {
  await userEvent.click(await screen.findByRole("button", { name: `Options for ${name}` }));
  await userEvent.click(await screen.findByRole("menuitem", { name: item }));
  return within(await screen.findByRole("dialog"));
}

describe("new chat screen", () => {
  it("is where the app starts, ready to ask across all documents", async () => {
    renderAt("/");

    expect(await screen.findByRole("heading", { name: "New chat" })).toBeInTheDocument();
    expect(screen.getByLabelText("Ask about your documents")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Search in: All documents" })).toBeInTheDocument();
    expect(await screen.findByText(/Searching 3 shared documents and 2 of yours/)).toBeVisible();
  });

  it("lists collections with the names of their documents", async () => {
    renderAt("/chat");

    const card = await collectionCard(/HR questions/);

    expect(card).toHaveTextContent("2 documents");
    expect(card).toHaveTextContent("HR_Policy_2026.pdf, Employee_Handbook.pdf");
  });

  it("selects a collection from its card, and clears it on a second click", async () => {
    renderAt("/chat");

    await userEvent.click(await collectionCard(/HR questions/));

    expect(await screen.findByText("Searching 2 documents in HR questions")).toBeVisible();
    expect(screen.getByRole("button", { name: "Search in: HR questions" })).toBeInTheDocument();
    const selected = screen.getByRole("button", { name: /HR questions/, pressed: true });

    await userEvent.click(selected);

    expect(await screen.findByRole("button", { name: "Search in: All documents" })).toBeVisible();
  });

  it("selects a collection from the scope control", async () => {
    renderAt("/chat");

    await userEvent.click(await screen.findByRole("button", { name: "Search in: All documents" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Safety audits" }));

    expect(await screen.findByText("Searching 1 document in Safety audits")).toBeVisible();
  });

  it("doesn't list another user's collection, including for an admin", async () => {
    signInAs("admin");
    renderAt("/chat");

    await collectionCard(/HR questions/);

    expect(screen.queryByText(/Maly's claims/)).not.toBeInTheDocument();
  });

  it("explains collections when there are none", async () => {
    renderAt("/chat", http.get("/api/collections", () => HttpResponse.json({ items: [], total: 0 })));

    expect(await screen.findByText("Chat with only the documents you choose")).toBeInTheDocument();
  });

  it("still lets the user ask when collections can't load", async () => {
    let attempts = 0;
    renderAt(
      "/chat",
      http.get("/api/collections", () => {
        attempts += 1;
        return attempts === 1
          ? HttpResponse.json({ code: "forbidden", message: "No." }, { status: 403 })
          : undefined;
      }),
    );

    expect(await screen.findByText("Couldn't load your collections.")).toBeInTheDocument();
    expect(screen.getByLabelText("Ask about your documents")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(await collectionCard(/HR questions/)).toBeInTheDocument();
  });

  it("New chat clears a selected collection", async () => {
    renderAt("/chat?collection=col1");

    await screen.findByRole("button", { name: "Search in: HR questions" });
    await userEvent.click(screen.getByRole("link", { name: /^\+\s+New chat$/ }));

    expect(await screen.findByRole("button", { name: "Search in: All documents" })).toBeVisible();
  });

  it("has no separate Home or Chat links", async () => {
    renderAt("/chat");

    await screen.findByRole("heading", { name: "New chat" });
    const main = within(screen.getByRole("navigation", { name: "Main" }));

    expect(main.queryByRole("link", { name: "Home" })).not.toBeInTheDocument();
    expect(main.queryByRole("link", { name: "Chat" })).not.toBeInTheDocument();
    expect(main.getByRole("link", { name: "Documents" })).toBeInTheDocument();
  });
});

describe("chatting in a collection", () => {
  it("answers from a document in the collection and shows the scope", async () => {
    renderAt("/chat?collection=col1");

    await ask("How much annual leave do I get?");

    expect(await screen.findByText(/New employees receive 15 days/)).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: /HR_Policy_2026\.pdf/ })).toBeInTheDocument();
    const header = within(screen.getByRole("banner"));
    expect(await header.findByText("HR questions")).toBeInTheDocument();
  });

  it("shows the scope of a saved chat", async () => {
    renderAt("/chat/c1");

    await screen.findByText(/New employees receive 15 days/);

    expect(await within(screen.getByRole("banner")).findByText("HR questions")).toBeVisible();
  });

  it("shows All documents as the scope of an ordinary chat", async () => {
    renderAt("/chat/c6");

    await screen.findByText(/Invoice INV-2041/);

    expect(within(screen.getByRole("banner")).getByText("All documents")).toBeInTheDocument();
  });

  it("doesn't answer from a document outside the collection", async () => {
    renderAt("/chat?collection=col1");

    await ask("Which quarter had the most safety incidents?");

    expect(await screen.findByText("This collection doesn't cover this")).toBeInTheDocument();
    expect(screen.queryByText(/Q4 had the most incidents/)).not.toBeInTheDocument();
    const log = within(screen.getByRole("log"));
    expect(log.queryByText("Q3_Safety_Audit.pdf")).not.toBeInTheDocument();
    expect(log.getByText("HR_Policy_2026.pdf")).toBeInTheDocument();
  });

  it("can search all documents with the same question", async () => {
    const question = "Which quarter had the most safety incidents?";
    renderAt("/chat?collection=col1");

    await ask(question);
    const searchAll = await screen.findByRole("button", { name: "Search all documents" });
    await waitFor(() => expect(searchAll).toBeEnabled());
    await userEvent.click(searchAll);

    expect(await screen.findByText(/Q4 had the most incidents/)).toBeInTheDocument();
    expect(screen.getByText(question, { selector: "p" })).toBeInTheDocument();
    expect(within(screen.getByRole("banner")).getByText("All documents")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Search all documents" })).not.toBeInTheDocument();
  });

  it("doesn't offer that action outside a collection", async () => {
    renderAt("/chat/c3");

    expect(await screen.findByText("Your documents don't cover this")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Search all documents" })).not.toBeInTheDocument();
  });

  it("says so when a collection doesn't exist, without a question box", async () => {
    renderAt("/chat?collection=missing");

    expect(
      await screen.findByText("This collection doesn't exist or was deleted."),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText("Ask about your documents")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Start a new chat" })).toHaveAttribute("href", "/chat");
  });

  it("treats another user's collection as missing", async () => {
    renderAt("/chat?collection=col3");

    expect(
      await screen.findByText("This collection doesn't exist or was deleted."),
    ).toBeInTheDocument();
  });
});

describe("collections that can't answer yet", () => {
  const collectionWith = (documentCount: number) =>
    http.get("/api/collections/col1", () =>
      HttpResponse.json({
        id: "col1",
        name: "HR questions",
        document_ids: documentCount ? ["d6"] : [],
        document_names: documentCount ? ["Annual_Report_Draft.pdf"] : [],
        document_count: documentCount,
        ready_document_count: 0,
        updated_at: "2026-10-28T03:00:00Z",
      }),
    );

  it("blocks asking in an empty collection and offers to add documents", async () => {
    renderAt("/chat?collection=col1", collectionWith(0));

    expect(await screen.findByText(/This collection has no documents yet/)).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Ask about your documents"), "Anything?");
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();

    await userEvent.click(screen.getByRole("button", { name: "Add documents" }));

    expect(await screen.findByRole("dialog")).toHaveTextContent("Edit collection");
  });

  it("explains when its documents aren't ready", async () => {
    renderAt("/chat?collection=col1", collectionWith(1));

    expect(await screen.findByText(/documents aren't ready yet/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
  });
});

describe("creating and editing", () => {
  const openNewDialog = async () => {
    await userEvent.click(await screen.findByRole("button", { name: /New collection/ }));
    return within(await screen.findByRole("dialog"));
  };

  it("creates a collection from documents the user can access, and selects it", async () => {
    renderAt("/chat");

    const dialog = await openNewDialog();
    expect(dialog.getByRole("button", { name: "Create" })).toBeDisabled();

    await userEvent.type(dialog.getByLabelText("Name"), "Contracts");
    await userEvent.click(await dialog.findByRole("checkbox", { name: /My_Contract_Draft\.pdf/ }));
    expect(dialog.getByText("1 document selected")).toBeInTheDocument();
    await userEvent.click(dialog.getByRole("button", { name: "Create" }));

    expect(await screen.findByText("Searching 1 document in Contracts")).toBeVisible();
    expect(screen.getByRole("button", { name: /Contracts/, pressed: true })).toHaveTextContent(
      "My_Contract_Draft.pdf",
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("doesn't offer another user's private documents", async () => {
    signInAs("admin");
    renderAt("/chat");

    const dialog = await openNewDialog();

    await dialog.findByRole("checkbox", { name: /HR_Policy_2026\.pdf/ });
    expect(dialog.queryByText("Maly_Expense_Claims.pdf")).not.toBeInTheDocument();
  });

  it("filters the document picker", async () => {
    renderAt("/chat");

    const dialog = await openNewDialog();
    await dialog.findByRole("checkbox", { name: /HR_Policy_2026\.pdf/ });

    await userEvent.type(dialog.getByLabelText("Search your documents"), "handbook");

    expect(dialog.queryByRole("checkbox", { name: /HR_Policy_2026\.pdf/ })).not.toBeInTheDocument();
    expect(dialog.getByRole("checkbox", { name: /Employee_Handbook\.pdf/ })).toBeInTheDocument();
  });

  it("edits a collection, showing what it already contains", async () => {
    renderAt("/chat");

    const dialog = await openCardMenu("HR questions", "Edit");

    expect(dialog.getByLabelText("Name")).toHaveValue("HR questions");
    const handbook = await dialog.findByRole("checkbox", { name: /Employee_Handbook\.pdf/ });
    expect(handbook).toBeChecked();

    await userEvent.click(handbook);
    await userEvent.clear(dialog.getByLabelText("Name"));
    await userEvent.type(dialog.getByLabelText("Name"), "HR rules");
    await userEvent.click(dialog.getByRole("button", { name: "Save" }));

    expect(await collectionCard(/HR rules/)).toHaveTextContent("1 document");
  });

  it("keeps the dialog open with an error if saving fails", async () => {
    renderAt(
      "/chat",
      http.post("/api/collections", () =>
        HttpResponse.json({ code: "unavailable", message: "Down." }, { status: 503 }),
      ),
    );

    const dialog = await openNewDialog();
    await userEvent.type(dialog.getByLabelText("Name"), "Contracts");
    await userEvent.click(dialog.getByRole("button", { name: "Create" }));

    expect(await dialog.findByRole("alert")).toHaveTextContent("Couldn't save this collection");
  });
});

describe("deleting", () => {
  it("warns that documents and conversations are kept, then removes the card", async () => {
    renderAt("/chat");

    const dialog = await openCardMenu("HR questions", "Delete");
    expect(dialog.getByText(/documents and conversations are kept/)).toBeInTheDocument();
    await userEvent.click(dialog.getByRole("button", { name: "Delete" }));

    await waitFor(() =>
      expect(screen.queryByRole("button", { name: /Options for HR questions/ })).not.toBeInTheDocument(),
    );
  });

  it("returns to all documents when the selected collection is deleted", async () => {
    renderAt("/chat?collection=col1");

    const dialog = await openCardMenu("HR questions", "Delete");
    await userEvent.click(dialog.getByRole("button", { name: "Delete" }));

    expect(await screen.findByRole("button", { name: "Search in: All documents" })).toBeVisible();
    expect(screen.queryByText("This collection doesn't exist or was deleted.")).not.toBeInTheDocument();
  });

  it("moves a collection's chats to All documents in the sidebar", async () => {
    useHandlers();
    renderApp(<App />, "/chat?collection=col1");
    await ask("How much annual leave do I get?");
    const chats = within(screen.getByRole("navigation", { name: "Chats" }));
    expect(await chats.findByRole("button", { name: /HR questions/ })).toBeInTheDocument();

    await userEvent.click(await screen.findByRole("link", { name: /^\+\s+New chat$/ }));
    const dialog = await openCardMenu("HR questions", "Delete");
    await userEvent.click(dialog.getByRole("button", { name: "Delete" }));

    await waitFor(() =>
      expect(chats.queryByRole("button", { name: /HR questions/ })).not.toBeInTheDocument(),
    );
    expect(chats.getByRole("link", { name: "How much annual leave do I get?" })).toBeInTheDocument();
  });

  it("removes a deleted document from collections, keeping the collection", async () => {
    signInAs("editor");
    useHandlers();

    await api.deleteDocument("d3");

    await expect(api.getCollection("col2")).resolves.toMatchObject({
      document_ids: [],
      document_names: [],
      document_count: 0,
    });
  });
});

describe("sidebar chat groups", () => {
  const chat = (id: string, title: string, collectionId: string | null, day = 1) =>
    ({
      id,
      title,
      collection_id: collectionId,
      updated_at: `2026-10-${String(day).padStart(2, "0")}T03:00:00Z`,
    }) satisfies ConversationSummary;

  const withChats = (items: ConversationSummary[]) =>
    http.get("/api/conversations", () => HttpResponse.json({ items, total: items.length }));

  const sidebar = async () => within(await screen.findByRole("navigation", { name: "Chats" }));

  const groupNames = async () =>
    (await sidebar())
      .getAllByRole("button", { expanded: true })
      .map((button) => button.textContent);

  it("groups chats under their collection, with All documents first", async () => {
    renderAt(
      "/chat",
      withChats([
        chat("c10", "Newest safety chat", "col2", 9),
        chat("c11", "Older general chat", null, 3),
        chat("c12", "Older HR chat", "col1", 2),
      ]),
    );

    await (await sidebar()).findByRole("link", { name: "Newest safety chat" });

    expect(await groupNames()).toEqual([
      expect.stringContaining("All documents"),
      expect.stringContaining("Safety audits"),
      expect.stringContaining("HR questions"),
    ]);
  });

  it("lists every collection, even with no chats", async () => {
    renderAt("/chat", withChats([chat("c10", "Only chat", "col1")]));

    const groups = await sidebar();
    await groups.findByRole("link", { name: "Only chat" });

    expect(groups.getByRole("button", { name: /Safety audits/ })).toBeInTheDocument();
    expect(groups.getByRole("button", { name: /All documents/ })).toBeInTheDocument();
    expect(groups.getAllByText("No chats yet")).toHaveLength(2);
  });

  it("separates the sample chats into their collections", async () => {
    renderAt("/chat");

    const groups = await sidebar();
    const leave = await groups.findByRole("link", { name: "Leave policy questions" });
    const safety = groups.getByRole("link", { name: "Q3 safety audit summary" });

    expect(leave.closest("ul")).toContainElement(
      groups.getByRole("link", { name: "Old leave question" }),
    );
    expect(leave.closest("ul")).not.toContainElement(safety);
    expect(leave.closest("ul")).not.toContainElement(
      groups.getByRole("link", { name: "Supplier invoice total" }),
    );
  });

  it("closes a group, showing its chat count, and remembers that", async () => {
    renderAt("/chat", withChats([chat("c10", "HR chat", "col1")]));

    await userEvent.click(await (await sidebar()).findByRole("button", { name: /HR questions/ }));

    expect((await sidebar()).queryByRole("link", { name: "HR chat" })).not.toBeInTheDocument();
    expect((await sidebar()).getByRole("button", { name: /HR questions/ })).toHaveTextContent("1");
    expect(localStorage.getItem("sidebar-closed-groups")).toContain("col1");
  });

  it("keeps the open chat's group open", async () => {
    localStorage.setItem("sidebar-closed-groups", JSON.stringify(["col1"]));
    renderAt("/chat/c1");

    expect(await (await sidebar()).findByRole("link", { name: "Leave policy questions" })).toBeVisible();
    expect((await sidebar()).getByRole("button", { name: /HR questions/ })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  });

  it("shows 5 chats, then Show more", async () => {
    const items = [1, 2, 3, 4, 5, 6, 7].map((n) => chat(`c${n}`, `Chat ${n}`, null, 10 - n));
    renderAt("/chat", withChats(items));

    await (await sidebar()).findByRole("link", { name: "Chat 5" });
    expect((await sidebar()).queryByRole("link", { name: "Chat 6" })).not.toBeInTheDocument();

    await userEvent.click((await sidebar()).getByRole("button", { name: "Show 2 more" }));
    expect((await sidebar()).getByRole("link", { name: "Chat 7" })).toBeInTheDocument();

    await userEvent.click((await sidebar()).getByRole("button", { name: "Show less" }));
    expect((await sidebar()).queryByRole("link", { name: "Chat 7" })).not.toBeInTheDocument();
  });

  it("starts a new chat in a group's collection", async () => {
    renderAt("/chat", withChats([chat("c10", "HR chat", "col1")]));

    await userEvent.click(await (await sidebar()).findByRole("link", { name: "New chat in HR questions" }));

    expect(await screen.findByText("Searching 2 documents in HR questions")).toBeVisible();
  });

  it("shows chats even if collection names can't load", async () => {
    renderAt(
      "/chat",
      withChats([chat("c10", "HR chat", "col1")]),
      http.get("/api/collections", () =>
        HttpResponse.json({ code: "forbidden", message: "No." }, { status: 403 }),
      ),
    );

    expect(await (await sidebar()).findByRole("link", { name: "HR chat" })).toBeInTheDocument();
  });
});

describe("placeholder API rules", () => {
  it("rejects a collection with a document the user can't access", async () => {
    useHandlers();

    await expect(
      api.createCollection({ name: "Sneaky", document_ids: ["d8"] }),
    ).rejects.toMatchObject({ status: 422 });
  });

  it.each(["getCollection", "deleteCollection"] as const)(
    "%s returns 404 for another user's collection, including for an admin",
    async (method) => {
      signInAs("admin");
      useHandlers();

      const error = await api[method]("col3").catch((caught: unknown) => caught);

      expect(error).toBeInstanceOf(ApiError);
      expect(error).toMatchObject({ status: 404 });
    },
  );

  it("can't start a conversation in another user's collection", async () => {
    useHandlers();

    await expect(api.createConversation("col3")).rejects.toMatchObject({ status: 404 });
  });
});
