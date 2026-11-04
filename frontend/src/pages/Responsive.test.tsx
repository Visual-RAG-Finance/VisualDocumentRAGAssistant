import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { App } from "@/App";
import { renderApp, setupMockApi, signInAs } from "@/test/utils";

const { useHandlers } = setupMockApi();

function useScreen(isDesktop: boolean) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: isDesktop,
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}

function renderAt(route: string) {
  useHandlers();
  renderApp(<App />, route);
}

beforeEach(() => signInAs("employee"));
afterEach(() => useScreen(true));

describe("sidebar on a desktop screen", () => {
  beforeEach(() => useScreen(true));

  it("starts open, beside the page", async () => {
    renderAt("/documents");

    expect(await screen.findByRole("navigation", { name: "Chats" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Open sidebar" })).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("collapses and reopens, keeping the page", async () => {
    renderAt("/documents");

    await userEvent.click(await screen.findByRole("button", { name: "Close sidebar" }));

    expect(screen.queryByRole("navigation", { name: "Chats" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Documents" })).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Open sidebar" }));

    expect(screen.getByRole("navigation", { name: "Chats" })).toBeInTheDocument();
  });

  it("remembers that it was collapsed", async () => {
    localStorage.setItem("sidebar-open", "false");
    renderAt("/documents");

    expect(await screen.findByRole("button", { name: "Open sidebar" })).toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "Chats" })).not.toBeInTheDocument();
  });

  it("offers the open button on the document viewer too", async () => {
    localStorage.setItem("sidebar-open", "false");
    renderAt("/documents/d1");

    expect(await screen.findByRole("button", { name: "Open sidebar" })).toBeInTheDocument();
  });
});

describe("animated collapse", () => {
  beforeEach(() => useScreen(true));

  it("keeps the collapsed sidebar out of keyboard and screen reader reach", async () => {
    localStorage.setItem("sidebar-open", "false");
    renderAt("/documents");

    await screen.findByRole("button", { name: "Open sidebar" });
    const hiddenNav = document.querySelector('nav[aria-label="Chats"]');

    expect(hiddenNav?.closest("[inert]")).not.toBeNull();
    expect(hiddenNav?.closest('[aria-hidden="true"]')).not.toBeNull();
  });

  it("keeps a closed chat group's links out of keyboard reach", async () => {
    localStorage.setItem("sidebar-closed-groups", JSON.stringify(["col2"]));
    renderAt("/documents");

    const group = await screen.findByRole("button", { name: /Safety audits/ });
    const hiddenLink = await waitFor(() => {
      const link = screen.getByRole("link", { name: "Q3 safety audit summary", hidden: true });
      return link;
    });

    expect(group).toHaveAttribute("aria-expanded", "false");
    expect(hiddenLink.closest("[inert]")).not.toBeNull();
  });
});

describe("sidebar on a phone or tablet", () => {
  beforeEach(() => useScreen(false));

  const openDrawer = async () => {
    await userEvent.click(await screen.findByRole("button", { name: "Open sidebar" }));
    return within(await screen.findByRole("dialog", { name: "Menu" }));
  };

  it("starts closed, leaving the page visible", async () => {
    renderAt("/chat");

    expect(await screen.findByLabelText("Ask about your documents")).toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "Chats" })).not.toBeInTheDocument();
  });

  it("ignores a desktop choice to keep the sidebar open", async () => {
    localStorage.setItem("sidebar-open", "true");
    renderAt("/chat");

    expect(await screen.findByRole("button", { name: "Open sidebar" })).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("opens as a drawer and closes after following a link", async () => {
    renderAt("/chat");

    const drawer = await openDrawer();
    await userEvent.click(drawer.getByRole("link", { name: "Documents" }));

    expect(await screen.findByRole("heading", { name: "Documents" })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("closes when following a link to the page already showing", async () => {
    renderAt("/chat");

    const drawer = await openDrawer();
    await userEvent.click(drawer.getByRole("link", { name: /^\+\s+New chat$/ }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("closes with Esc and the close button", async () => {
    renderAt("/chat");

    await openDrawer();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    const drawer = await openDrawer();
    await userEvent.click(drawer.getByRole("button", { name: "Close sidebar" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("stays open when a group is toggled", async () => {
    renderAt("/chat");

    const drawer = await openDrawer();
    await userEvent.click(await drawer.findByRole("button", { name: /HR questions/ }));

    expect(screen.getByRole("dialog", { name: "Menu" })).toBeInTheDocument();
  });

  it("can delete a chat from inside the drawer", async () => {
    renderAt("/chat");

    const drawer = await openDrawer();
    await userEvent.click(
      await drawer.findByRole("button", { name: "Options for Leave policy questions" }),
    );
    await userEvent.click(await screen.findByRole("menuitem", { name: "Delete" }));
    const confirm = await screen.findByRole("dialog", { name: "Delete this conversation?" });
    await userEvent.click(within(confirm).getByRole("button", { name: "Delete" }));

    await waitFor(() =>
      expect(screen.queryByRole("link", { name: "Leave policy questions" })).not.toBeInTheDocument(),
    );
  });
});
