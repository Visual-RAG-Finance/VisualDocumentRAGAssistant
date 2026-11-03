import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it } from "vitest";

import { App } from "@/App";
import { renderApp, setupMockApi, signInAs } from "@/test/utils";

const { useHandlers } = setupMockApi();

beforeEach(() => signInAs("employee"));

function renderAt(route: string) {
  useHandlers();
  renderApp(<App />, route);
}

const chip = (name: RegExp) => screen.findByRole("button", { name });

describe("source panel", () => {
  it("opens the cited page with its area highlighted when a chip is clicked", async () => {
    renderAt("/chat/c1");
    expect(screen.queryByRole("complementary", { name: "Source" })).not.toBeInTheDocument();

    const hrChip = await chip(/HR_Policy_2026\.pdf/);
    await userEvent.click(hrChip);

    const panel = screen.getByRole("complementary", { name: "Source" });
    expect(hrChip).toHaveAttribute("aria-pressed", "true");
    expect(within(panel).getByText(/Page 4 of 18\s+·\s+Shared/)).toBeInTheDocument();
    expect(
      await within(panel).findByRole("img", { name: "Page 4 of HR_Policy_2026.pdf" }),
    ).toBeInTheDocument();
    expect(within(panel).getByTestId("citation-highlight")).toHaveStyle({
      left: "12%",
      top: "30%",
      width: "76%",
    });
  });

  it("switches to another citation", async () => {
    renderAt("/chat/c1");

    await userEvent.click(await chip(/HR_Policy_2026\.pdf/));
    await userEvent.click(await chip(/Employee_Handbook\.pdf/));

    const panel = screen.getByRole("complementary", { name: "Source" });
    expect(within(panel).getByText(/Page 12 of 76/)).toBeInTheDocument();
    expect(await chip(/HR_Policy_2026\.pdf/)).toHaveAttribute("aria-pressed", "false");
  });

  it("shows when a citation is a figure", async () => {
    renderAt("/chat/c2");

    await userEvent.click(await chip(/Q3_Safety_Audit\.pdf/));

    expect(screen.getByText(/Page 11 of 42\s+·\s+Shared\s+·\s+Figure/)).toBeInTheDocument();
  });

  it("shows when a citation comes from a scanned page", async () => {
    renderAt("/chat/c6");

    await userEvent.click(await chip(/Vendor_Invoices_Scan\.pdf/));

    expect(
      screen.getByText(/Page 2 of 24\s+·\s+Private\s+·\s+Scanned, read with OCR/),
    ).toBeInTheDocument();
  });

  it("closes with the close button", async () => {
    renderAt("/chat/c1");

    await userEvent.click(await chip(/HR_Policy_2026\.pdf/));
    await userEvent.click(screen.getByRole("button", { name: "Close source" }));

    expect(screen.queryByRole("complementary", { name: "Source" })).not.toBeInTheDocument();
  });

  it("closes with Esc", async () => {
    renderAt("/chat/c1");

    await userEvent.click(await chip(/HR_Policy_2026\.pdf/));
    await userEvent.keyboard("{Escape}");

    await waitFor(() =>
      expect(screen.queryByRole("complementary", { name: "Source" })).not.toBeInTheDocument(),
    );
  });

  it("stays open when the link is reopened", async () => {
    renderAt("/chat/c1?source=m2.2");

    expect(await screen.findByRole("complementary", { name: "Source" })).toHaveTextContent(
      "Employee_Handbook.pdf",
    );
  });

  it("doesn't open for a citation to a deleted document", async () => {
    renderAt("/chat/c5?source=m9.2");

    await screen.findByText(/Employee_Handbook\.pdf\s+·\s+removed/);

    expect(screen.queryByRole("button", { name: /removed/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("complementary", { name: "Source" })).not.toBeInTheDocument();
  });

  it("explains when the page can't be shown", async () => {
    useHandlers(
      http.get("/api/documents/:id/pages/:page/image", () =>
        HttpResponse.json({ code: "document_not_found", message: "Not found." }, { status: 404 }),
      ),
    );
    renderApp(<App />, "/chat/c1?source=m2.1");

    expect(await screen.findByText("This page isn't available.")).toBeInTheDocument();
  });

  it("opens the full document on the cited page, still highlighted", async () => {
    renderAt("/chat/c1");

    await userEvent.click(await chip(/HR_Policy_2026\.pdf/));
    await userEvent.click(screen.getByRole("link", { name: "Open full document" }));

    expect(await screen.findByRole("heading", { name: "HR_Policy_2026.pdf" })).toBeInTheDocument();
    expect(screen.getByText("Page 4 of 18")).toBeInTheDocument();
    expect(await screen.findByTestId("citation-highlight")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Next page" }));
    await screen.findByText("Page 5 of 18");
    expect(screen.queryByTestId("citation-highlight")).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Previous page" }));
    expect(await screen.findByTestId("citation-highlight")).toBeInTheDocument();
  });
});

describe("document viewer", () => {
  it("moves between pages and drops the highlight on other pages", async () => {
    renderAt("/documents/d1?page=4");

    await screen.findByText("Page 4 of 18");
    await userEvent.click(screen.getByRole("button", { name: "Next page" }));
    expect(await screen.findByText("Page 5 of 18")).toBeInTheDocument();
    expect(screen.queryByTestId("citation-highlight")).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Previous page" }));
    expect(await screen.findByText("Page 4 of 18")).toBeInTheDocument();
  });

  it("jumps to a page from its thumbnail", async () => {
    renderAt("/documents/d1?page=4");

    await userEvent.click(await screen.findByRole("button", { name: "Go to page 2" }));

    expect(await screen.findByText("Page 2 of 18")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Go to page 2" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("disables moving past the first and last page", async () => {
    renderAt("/documents/d4?page=1");

    await screen.findByText("Page 1 of 9");
    expect(screen.getByRole("button", { name: "Previous page" })).toBeDisabled();

    await userEvent.click(screen.getByRole("button", { name: "Go to page 4" }));
    await screen.findByText("Page 4 of 9");
    expect(screen.getByRole("button", { name: "Previous page" })).toBeEnabled();
  });

  it("keeps a page number from the URL within the document", async () => {
    renderAt("/documents/d4?page=500");

    expect(await screen.findByText("Page 9 of 9")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next page" })).toBeDisabled();
  });

  it("shows a message for a document that can't be opened", async () => {
    renderAt("/documents/d6");

    expect(
      await screen.findByText("This document doesn't exist or isn't available to you."),
    ).toBeInTheDocument();
  });

  it("offers Try again when the document can't load", async () => {
    let attempts = 0;
    useHandlers(
      http.get("/api/documents/d1", () => {
        attempts += 1;
        return attempts === 1
          ? HttpResponse.json({ code: "forbidden", message: "No." }, { status: 403 })
          : undefined;
      }),
    );
    renderApp(<App />, "/documents/d1");

    await userEvent.click(await screen.findByRole("button", { name: "Try again" }));

    expect(await screen.findByRole("heading", { name: "HR_Policy_2026.pdf" })).toBeInTheDocument();
  });

  it("offers one Try again when page images fail, not one inside each thumbnail", async () => {
    useHandlers(
      http.get("/api/documents/:id/pages/:page/image", () =>
        HttpResponse.json({ code: "forbidden", message: "No." }, { status: 403 }),
      ),
    );
    renderApp(<App />, "/documents/d1?page=4");

    expect(await screen.findByText("Couldn't load this page.")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Try again" })).toHaveLength(1);
  });

  it("has a link back to Documents", async () => {
    renderAt("/documents/d1");

    expect(await screen.findByRole("link", { name: /Documents/, current: false })).toBeVisible();
    expect(screen.getByRole("link", { name: /←/ })).toHaveAttribute("href", "/documents");
  });
});
