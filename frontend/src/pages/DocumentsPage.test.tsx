import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse, type RequestHandler } from "msw";
import { describe, expect, it } from "vitest";

import { App } from "@/App";
import { api } from "@/services/api";
import { renderApp, setupMockApi, signInAs } from "@/test/utils";
import type { Role } from "@/types/api";

const { useHandlers } = setupMockApi({ processingMs: 200 });

function renderDocuments(role: Role, ...overrides: RequestHandler[]) {
  signInAs(role);
  useHandlers(...overrides);
  renderApp(<App />, "/documents");
}

const row = async (filename: string) => {
  // A cell, because a chosen file's name also appears in the upload dialog.
  const cell = await screen.findByRole("cell", { name: filename });
  return cell.closest("tr")!;
};

const processingDocuments = () =>
  HttpResponse.json({
    items: [
      {
        id: "d9",
        filename: "Scan.pdf",
        visibility: "private",
        status: "processing",
        stage: "ocr",
        progress: 60,
        error: null,
        page_count: null,
        uploaded_at: "2026-11-03T03:00:00Z",
        owner: null,
        can_open: false,
        can_delete: true,
        can_retry: false,
        can_add_to_collection: true,
        collection_ids: [],
      },
    ],
    total: 1,
  });

const pdf = (name: string) => new File(["%PDF"], name, { type: "application/pdf" });

async function openUploadDialog() {
  await userEvent.click(await screen.findByRole("button", { name: "Upload PDF" }));
  return screen.findByRole("dialog");
}

async function openRowMenu(filename: string) {
  await userEvent.click(await screen.findByRole("button", { name: `Actions for ${filename}` }));
}

describe("documents list", () => {
  it("shows name, visibility, status, pages and date", async () => {
    renderDocuments("employee");

    const hr = within(await row("HR_Policy_2026.pdf"));
    expect(hr.getByText("Shared")).toBeInTheDocument();
    expect(hr.getByText(/Ready/)).toBeInTheDocument();
    expect(hr.getByText("18")).toBeInTheDocument();
    expect(hr.getByText("12 Oct 2026")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "HR_Policy_2026.pdf" })).toHaveAttribute(
      "href",
      "/documents/d1",
    );
  });

  it("doesn't link to a document that is still processing", async () => {
    renderDocuments("employee", http.get("/api/documents", processingDocuments));

    await row("Scan.pdf");

    expect(screen.queryByRole("link", { name: "Scan.pdf" })).not.toBeInTheDocument();
  });

  it("shows processing progress", async () => {
    renderDocuments("employee", http.get("/api/documents", processingDocuments));

    expect(await screen.findByText(/Processing · OCR 60%/)).toBeInTheDocument();
  });

  it("filters by search text", async () => {
    renderDocuments("employee");
    await row("HR_Policy_2026.pdf");

    await userEvent.type(screen.getByLabelText("Search documents"), "handbook");

    await waitFor(() => expect(screen.queryByText("HR_Policy_2026.pdf")).not.toBeInTheDocument());
    expect(screen.getByText("Employee_Handbook.pdf")).toBeInTheDocument();
  });

  it("filters by visibility", async () => {
    renderDocuments("employee");
    await row("HR_Policy_2026.pdf");

    await userEvent.click(screen.getByRole("button", { name: "Private" }));

    await waitFor(() => expect(screen.queryByText("HR_Policy_2026.pdf")).not.toBeInTheDocument());
    expect(screen.getByText("My_Contract_Draft.pdf")).toBeInTheDocument();
  });

  it("explains when a search finds nothing, keeping the search box", async () => {
    renderDocuments("employee");
    await row("HR_Policy_2026.pdf");

    await userEvent.type(screen.getByLabelText("Search documents"), "nothing-matches");

    expect(await screen.findByText("No documents match your search or filters.")).toBeInTheDocument();
    expect(screen.getByLabelText("Search documents")).toBeInTheDocument();
  });

  it("shows an empty state with an upload button when there are no documents", async () => {
    renderDocuments(
      "employee",
      http.get("/api/documents", () => HttpResponse.json({ items: [], total: 0 })),
    );

    expect(await screen.findByRole("heading", { name: "No documents yet" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Upload PDF" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Search documents")).not.toBeInTheDocument();
  });

  it("shows an error with Try again when the list can't load", async () => {
    let attempts = 0;
    renderDocuments(
      "employee",
      http.get("/api/documents", () => {
        attempts += 1;
        return attempts === 1
          ? HttpResponse.json({ code: "forbidden", message: "No." }, { status: 403 })
          : HttpResponse.json({ items: [], total: 0 });
      }),
    );

    await userEvent.click(await screen.findByRole("button", { name: "Try again" }));

    expect(await screen.findByRole("heading", { name: "No documents yet" })).toBeInTheDocument();
  });
});

describe("uploading", () => {
  it("defaults to private and doesn't let an employee choose shared", async () => {
    renderDocuments("employee");

    const dialog = within(await openUploadDialog());

    expect(dialog.getByRole("radio", { name: /Only me/ })).toBeChecked();
    expect(dialog.getByRole("radio", { name: /Everyone/ })).toBeDisabled();
    expect(dialog.getByText("Shared. Needs the editor role.")).toBeInTheDocument();
  });

  it.each<[Role]>([["editor"], ["admin"]])("lets %s choose shared", async (role) => {
    renderDocuments(role);

    const dialog = within(await openUploadDialog());

    expect(dialog.getByRole("radio", { name: /Everyone/ })).toBeEnabled();
    expect(dialog.getByText("Shared. Everyone can search it.")).toBeInTheDocument();
  });

  it("requires a file before uploading", async () => {
    renderDocuments("employee");

    const dialog = within(await openUploadDialog());

    expect(dialog.getByRole("button", { name: "Upload" })).toBeDisabled();
  });

  it("rejects a file that isn't a PDF", async () => {
    renderDocuments("employee");
    const dialog = within(await openUploadDialog());
    const user = userEvent.setup({ applyAccept: false });

    await user.upload(
      dialog.getByLabelText("Choose a PDF"),
      new File(["x"], "notes.txt", { type: "text/plain" }),
    );

    expect(dialog.getByRole("alert")).toHaveTextContent("Only PDF files can be uploaded.");
    expect(dialog.getByRole("button", { name: "Upload" })).toBeDisabled();
  });

  it("uploads a private file, which processes and becomes ready through polling", async () => {
    renderDocuments("employee");
    const dialog = within(await openUploadDialog());

    await userEvent.upload(dialog.getByLabelText("Choose a PDF"), pdf("Team_Notes.pdf"));
    expect(dialog.getByText("Team_Notes.pdf")).toBeInTheDocument();
    await userEvent.click(dialog.getByRole("button", { name: "Upload" }));

    const uploaded = within(await row("Team_Notes.pdf"));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(uploaded.getByText("Private")).toBeInTheDocument();
    expect(await uploaded.findByText(/Ready/)).toBeInTheDocument();
    expect(uploaded.getByText("12")).toBeInTheDocument();
  });

  it("lets an editor upload a shared file", async () => {
    renderDocuments("editor");
    const dialog = within(await openUploadDialog());

    await userEvent.upload(dialog.getByLabelText("Choose a PDF"), pdf("Company_Rules.pdf"));
    await userEvent.click(dialog.getByRole("radio", { name: /Everyone/ }));
    await userEvent.click(dialog.getByRole("button", { name: "Upload" }));

    expect(within(await row("Company_Rules.pdf")).getByText("Shared")).toBeInTheDocument();
  });

  it("shows the server's message when an upload is rejected, keeping the dialog open", async () => {
    renderDocuments(
      "employee",
      http.post("/api/documents", () =>
        HttpResponse.json(
          { code: "file_too_large", message: "This file is too large to upload." },
          { status: 413 },
        ),
      ),
    );
    const dialog = within(await openUploadDialog());

    await userEvent.upload(dialog.getByLabelText("Choose a PDF"), pdf("Huge.pdf"));
    await userEvent.click(dialog.getByRole("button", { name: "Upload" }));

    expect(await dialog.findByRole("alert")).toHaveTextContent("too large");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
});

describe("failed documents", () => {
  it("shows the error and retries until ready", async () => {
    renderDocuments("employee");

    const failed = within(await row("Scanned_Receipts.pdf"));
    expect(failed.getByText(/Failed/)).toBeInTheDocument();
    expect(failed.getByText("OCR couldn't read this file. Try again.")).toBeInTheDocument();

    await userEvent.click(failed.getByRole("button", { name: "Retry Scanned_Receipts.pdf" }));

    expect(await within(await row("Scanned_Receipts.pdf")).findByText(/Ready/)).toBeInTheDocument();
  });

  it("fails after processing when the file name says so", async () => {
    renderDocuments("employee");
    const dialog = within(await openUploadDialog());

    await userEvent.upload(dialog.getByLabelText("Choose a PDF"), pdf("Will_Fail.pdf"));
    await userEvent.click(dialog.getByRole("button", { name: "Upload" }));

    expect(await within(await row("Will_Fail.pdf")).findByText(/Failed/)).toBeInTheDocument();
  });

  it("shows an error if a retry fails", async () => {
    renderDocuments(
      "employee",
      http.post("/api/documents/:id/retry", () =>
        HttpResponse.json({ code: "unavailable", message: "Down." }, { status: 503 }),
      ),
    );

    await userEvent.click(
      await screen.findByRole("button", { name: "Retry Scanned_Receipts.pdf" }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't retry");
  });
});

describe("role rules on rows", () => {
  it("lets an employee collect a shared document, but not delete it", async () => {
    renderDocuments("employee");

    await openRowMenu("HR_Policy_2026.pdf");

    expect(await screen.findByRole("menuitem", { name: "Open" })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Add to collection" })).toBeInTheDocument();
    const del = screen.getByRole("menuitem", { name: "Delete" });
    expect(del).toHaveAttribute("aria-disabled", "true");
    expect(del).toHaveAttribute("title", "Only editors and admins can delete shared documents");

    await userEvent.click(del);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("lets an employee open and delete their own private document", async () => {
    renderDocuments("employee");

    await openRowMenu("My_Contract_Draft.pdf");

    expect(await screen.findByRole("menuitem", { name: "Open" })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Delete" })).toBeInTheDocument();
  });

  it.each<[Role]>([["editor"], ["admin"]])("lets %s delete a shared document", async (role) => {
    renderDocuments(role);

    await openRowMenu("HR_Policy_2026.pdf");

    expect(await screen.findByRole("menuitem", { name: "Delete" })).toBeInTheDocument();
  });

  it("doesn't offer Open while a document is processing", async () => {
    renderDocuments("employee", http.get("/api/documents", processingDocuments));

    await openRowMenu("Scan.pdf");

    expect(await screen.findByRole("menuitem", { name: "Delete" })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Add to collection" })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: "Open" })).not.toBeInTheDocument();
  });
});

describe("deleting a document", () => {
  it("warns about citations, then removes the document", async () => {
    renderDocuments("employee");

    await openRowMenu("My_Contract_Draft.pdf");
    await userEvent.click(await screen.findByRole("menuitem", { name: "Delete" }));
    const dialog = within(await screen.findByRole("dialog"));
    expect(dialog.getByText("Delete My_Contract_Draft.pdf?")).toBeInTheDocument();
    expect(dialog.getByText(/citations to this document will show as unavailable/)).toBeVisible();
    await userEvent.click(dialog.getByRole("button", { name: "Delete" }));

    await waitFor(() =>
      expect(screen.queryByText("My_Contract_Draft.pdf")).not.toBeInTheDocument(),
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("keeps the document when cancelled", async () => {
    renderDocuments("employee");

    await openRowMenu("My_Contract_Draft.pdf");
    await userEvent.click(await screen.findByRole("menuitem", { name: "Delete" }));
    await userEvent.click(await screen.findByRole("button", { name: "Cancel" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByText("My_Contract_Draft.pdf")).toBeInTheDocument();
  });

  it("shows a citation as removed in a chat after its document is deleted", async () => {
    renderDocuments("editor");

    await openRowMenu("HR_Policy_2026.pdf");
    await userEvent.click(await screen.findByRole("menuitem", { name: "Delete" }));
    await userEvent.click(
      within(await screen.findByRole("dialog")).getByRole("button", { name: "Delete" }),
    );
    await waitFor(() => expect(screen.queryByText("HR_Policy_2026.pdf")).not.toBeInTheDocument());
    await userEvent.click(screen.getByRole("link", { name: "Leave policy questions" }));

    expect(await screen.findByText(/HR_Policy_2026\.pdf\s+·\s+removed/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /HR_Policy_2026\.pdf/ })).not.toBeInTheDocument();
    expect(
      screen.getByText("HR_Policy_2026.pdf was deleted, so source 1 is no longer available."),
    ).toBeInTheDocument();
  });
});

describe("documents and collections", () => {
  it("shows a document's collections, including when there are several", async () => {
    renderDocuments("employee");

    const hr = within(await row("HR_Policy_2026.pdf"));
    expect(await hr.findByText("HR questions")).toBeInTheDocument();
    expect(within(await row("My_Contract_Draft.pdf")).getByText("—")).toBeInTheDocument();

    await openRowMenu("HR_Policy_2026.pdf");
    await userEvent.click(await screen.findByRole("menuitem", { name: "Add to collection" }));
    const dialog = within(await screen.findByRole("dialog"));
    await userEvent.click(await dialog.findByRole("checkbox", { name: "Safety audits" }));
    await userEvent.click(dialog.getByRole("button", { name: "Save" }));

    expect(await hr.findByText("+1")).toBeInTheDocument();
    expect(hr.getByTitle("HR questions, Safety audits")).toBeInTheDocument();
  });

  it("filters by collection", async () => {
    renderDocuments("employee");
    await row("My_Contract_Draft.pdf");

    await userEvent.selectOptions(
      await screen.findByLabelText("Filter by collection"),
      "Safety audits",
    );

    await waitFor(() =>
      expect(screen.queryByRole("cell", { name: "My_Contract_Draft.pdf" })).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("cell", { name: "Q3_Safety_Audit.pdf" })).toBeInTheDocument();
  });

  it("adds to a collection without copying the document", async () => {
    renderDocuments("employee");
    await openRowMenu("My_Contract_Draft.pdf");
    await userEvent.click(await screen.findByRole("menuitem", { name: "Add to collection" }));
    const dialog = within(await screen.findByRole("dialog"));
    expect(dialog.getByText(/doesn't copy or change the document/)).toBeInTheDocument();

    await userEvent.click(await dialog.findByRole("checkbox", { name: "HR questions" }));
    await userEvent.click(dialog.getByRole("button", { name: "Save" }));

    expect(
      await within(await row("My_Contract_Draft.pdf")).findByText("HR questions"),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("cell", { name: "My_Contract_Draft.pdf" })).toHaveLength(1);
  });

  it("removes from a collection, keeping the document", async () => {
    renderDocuments("employee");
    await openRowMenu("Q3_Safety_Audit.pdf");
    await userEvent.click(await screen.findByRole("menuitem", { name: "Add to collection" }));
    const dialog = within(await screen.findByRole("dialog"));

    await userEvent.click(await dialog.findByRole("checkbox", { name: "Safety audits", checked: true }));
    await userEvent.click(dialog.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    const safety = within(await row("Q3_Safety_Audit.pdf"));
    expect(await safety.findByText("—")).toBeInTheDocument();
  });

  it("can add an upload to a collection", async () => {
    renderDocuments("employee");
    const dialog = within(await openUploadDialog());

    await userEvent.upload(dialog.getByLabelText("Choose a PDF"), pdf("Leave_Notes.pdf"));
    await userEvent.selectOptions(
      await dialog.findByLabelText("Add to a collection (optional)"),
      "HR questions",
    );
    await userEvent.click(dialog.getByRole("button", { name: "Upload" }));

    expect(await within(await row("Leave_Notes.pdf")).findByText("HR questions")).toBeVisible();
  });

  it("warns that deleting removes a document from every collection", async () => {
    renderDocuments("editor");

    await openRowMenu("HR_Policy_2026.pdf");
    await userEvent.click(await screen.findByRole("menuitem", { name: "Delete" }));

    expect(await screen.findByRole("dialog")).toHaveTextContent("leave every collection");
  });

  it("doesn't reveal another user's collections, or offer theirs to an admin", async () => {
    renderDocuments("admin");
    await row("HR_Policy_2026.pdf");

    await userEvent.click(
      within(screen.getByRole("group", { name: "Whose documents" })).getByRole("button", {
        name: "All documents",
      }),
    );

    const other = within(await row("Maly_Expense_Claims.pdf"));
    expect(other.queryByText("Maly's claims")).not.toBeInTheDocument();
    expect(other.getByText("—")).toBeInTheDocument();
    expect(other.queryByRole("button", { name: /Actions for/ })).not.toBeInTheDocument();
  });

  it("can't link a document to another user's collection", async () => {
    signInAs("employee");
    useHandlers();

    await expect(api.setDocumentCollections("d1", ["col3"])).rejects.toMatchObject({ status: 404 });
  });

  it("explains how to get collections when there are none", async () => {
    renderDocuments(
      "employee",
      http.get("/api/collections", () => HttpResponse.json({ items: [], total: 0 })),
    );

    await openRowMenu("HR_Policy_2026.pdf");
    await userEvent.click(await screen.findByRole("menuitem", { name: "Add to collection" }));

    expect(await screen.findByText(/You don't have any collections yet/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  });
});

describe("admin all-documents view", () => {
  it("is only offered to admins", async () => {
    renderDocuments("editor");
    await row("HR_Policy_2026.pdf");

    expect(screen.queryByRole("group", { name: "Whose documents" })).not.toBeInTheDocument();
    expect(screen.queryByText("Maly_Expense_Claims.pdf")).not.toBeInTheDocument();
  });

  it("adds owners and other users' private documents as status only", async () => {
    renderDocuments("admin");
    await row("HR_Policy_2026.pdf");
    expect(screen.queryByText("Maly_Expense_Claims.pdf")).not.toBeInTheDocument();

    await userEvent.click(
      within(screen.getByRole("group", { name: "Whose documents" })).getByRole("button", {
        name: "All documents",
      }),
    );

    const other = within(await row("Maly_Expense_Claims.pdf"));
    expect(screen.getByRole("columnheader", { name: "Owner" })).toBeInTheDocument();
    expect(other.getByText("Maly Pich")).toBeInTheDocument();
    expect(other.getByText(/Ready/)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Maly_Expense_Claims.pdf" })).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Actions for Maly_Expense_Claims\.pdf/ }),
    ).not.toBeInTheDocument();
  });

  it("shows another user's failure without offering a retry", async () => {
    renderDocuments("admin");
    await row("HR_Policy_2026.pdf");

    await userEvent.click(
      within(screen.getByRole("group", { name: "Whose documents" })).getByRole("button", {
        name: "All documents",
      }),
    );

    const failed = within(await row("Maly_Visa_Scan.pdf"));
    expect(failed.getByText("OCR couldn't read this file. Try again.")).toBeInTheDocument();
    expect(failed.queryByRole("button", { name: /Retry/ })).not.toBeInTheDocument();
  });

  it("doesn't let an admin open another user's private document", async () => {
    signInAs("admin");
    useHandlers();
    renderApp(<App />, "/documents/d8");

    expect(
      await screen.findByText("This document doesn't exist or isn't available to you."),
    ).toBeInTheDocument();
  });
});
