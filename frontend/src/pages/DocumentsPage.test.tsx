import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse, type RequestHandler } from "msw";
import { describe, expect, it } from "vitest";

import { App } from "@/App";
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

    expect(await screen.findByText("No documents match your search.")).toBeInTheDocument();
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
  it("locks the shared rows for an employee, with the reason", async () => {
    renderDocuments("employee");

    const locked = await screen.findByRole("button", { name: /Actions for HR_Policy_2026\.pdf/ });

    expect(locked).toHaveAttribute("aria-disabled", "true");
    expect(locked).toHaveAttribute(
      "title",
      "Only editors and admins can delete shared documents",
    );
    await userEvent.click(locked);
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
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

  it("offers only Delete while a document is processing", async () => {
    renderDocuments("employee", http.get("/api/documents", processingDocuments));

    await openRowMenu("Scan.pdf");

    expect(await screen.findByRole("menuitem", { name: "Delete" })).toBeInTheDocument();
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

describe("admin all-documents view", () => {
  it("is only offered to admins", async () => {
    renderDocuments("editor");
    await row("HR_Policy_2026.pdf");

    expect(screen.queryByRole("button", { name: "All documents" })).not.toBeInTheDocument();
    expect(screen.queryByText("Maly_Expense_Claims.pdf")).not.toBeInTheDocument();
  });

  it("adds owners and other users' private documents as status only", async () => {
    renderDocuments("admin");
    await row("HR_Policy_2026.pdf");
    expect(screen.queryByText("Maly_Expense_Claims.pdf")).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "All documents" }));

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

    await userEvent.click(screen.getByRole("button", { name: "All documents" }));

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
