import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { useLocation } from "react-router";
import { describe, expect, it } from "vitest";

import { App } from "@/App";
import { createToken, DEMO_ACCOUNTS, getAccessToken } from "@/auth/mockAuth";
import { renderApp, setupMockApi, signInAs } from "@/test/utils";

const { useHandlers } = setupMockApi();

function CurrentPath() {
  return <output data-testid="path">{useLocation().pathname}</output>;
}

function renderAt(route: string) {
  useHandlers();
  renderApp(
    <>
      <App />
      <CurrentPath />
    </>,
    route,
  );
}

const fillSignIn = async (email: string) => {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText("Email"), email);
  await user.type(screen.getByLabelText("Password"), "any-password");
  await user.click(screen.getByRole("button", { name: "Sign in" }));
};

describe("mock sign-in", () => {
  it("sends a signed-out visitor to sign in, then back to the page they wanted", async () => {
    renderAt("/documents");

    expect(await screen.findByRole("heading", { name: "Sign in" })).toBeInTheDocument();
    await fillSignIn("sophea.chan@company.com");

    expect(await screen.findByRole("heading", { name: "Documents" })).toBeInTheDocument();
  });

  it("rejects an email with no account", async () => {
    renderAt("/login");

    await fillSignIn("nobody@company.com");

    expect(screen.getByRole("alert")).toHaveTextContent("No account uses this email.");
    expect(getAccessToken()).toBeNull();
  });

  it("never saves a password", async () => {
    renderAt("/login");

    await fillSignIn("sophea.chan@company.com");

    await screen.findByRole("heading", { name: "New chat" });
    expect(JSON.stringify({ ...localStorage })).not.toContain("any-password");
    expect(atob(getAccessToken()!.slice("mock.".length))).not.toContain("any-password");
  });

  it("signs in with a demo account", async () => {
    renderAt("/login");

    await userEvent.click(screen.getByRole("button", { name: /Vannak Heng/ }));

    expect(await screen.findByText(/^Editor\s+·/)).toBeInTheDocument();
  });

  it("starts at Chat after signing out from another page", async () => {
    signInAs("employee");
    renderAt("/documents");

    await userEvent.click(await screen.findByRole("button", { name: "Sign out" }));
    await screen.findByRole("heading", { name: "Sign in" });
    expect(getAccessToken()).toBeNull();

    await fillSignIn("sophea.chan@company.com");
    expect(await screen.findByRole("heading", { name: "New chat" })).toBeInTheDocument();
  });
});

describe("mock sign-up", () => {
  const fillSignUp = async (email: string) => {
    const user = userEvent.setup();
    await user.click(screen.getByRole("link", { name: "Sign up" }));
    await user.type(await screen.findByLabelText("Full name"), "New Person");
    await user.type(screen.getByLabelText("Email"), email);
    await user.type(screen.getByLabelText("Password"), "any-password");
    await user.click(screen.getByRole("button", { name: "Sign up" }));
  };

  it("creates an employee account and signs in", async () => {
    renderAt("/login");

    await fillSignUp("New.Person@company.com");

    expect(await screen.findByText("New Person")).toBeInTheDocument();
    expect(await screen.findByText(/^Employee\s+·/)).toBeInTheDocument();
    expect(JSON.stringify({ ...localStorage })).not.toContain("any-password");
  });

  it("rejects an email that is already used", async () => {
    renderAt("/login");

    await fillSignUp("sophea.chan@company.com");

    expect(screen.getByRole("alert")).toHaveTextContent("already uses this email");
  });
});

describe("session and access states", () => {
  it("shows session expired for an expired token, then returns to the same page", async () => {
    localStorage.setItem("mock-auth-token", createToken(DEMO_ACCOUNTS[0]!, Date.now() - 1000));
    renderAt("/documents");

    await screen.findByRole("heading", { name: "Your session has expired" });
    await userEvent.click(screen.getByRole("link", { name: "Sign in" }));
    await fillSignIn("sophea.chan@company.com");

    expect(await screen.findByRole("heading", { name: "Documents" })).toBeInTheDocument();
  });

  it("shows session expired when the API returns 401", async () => {
    signInAs("employee");
    useHandlers(
      http.get("/api/me", () =>
        HttpResponse.json({ code: "unauthorized", message: "Sign in." }, { status: 401 }),
      ),
    );
    renderApp(<App />, "/chat");

    expect(
      await screen.findByRole("heading", { name: "Your session has expired" }),
    ).toBeInTheDocument();
    expect(getAccessToken()).toBeNull();
  });

  it("shows no access to a user without a role", async () => {
    signInAs(null);
    renderAt("/chat");

    expect(await screen.findByRole("heading", { name: "No access yet" })).toBeInTheDocument();
    expect(screen.getByText("Signed in as rith.mao@company.com")).toBeInTheDocument();
  });

  it("blocks the Admin page for an employee", async () => {
    signInAs("employee");
    renderAt("/admin");

    expect(
      await screen.findByRole("heading", { name: "Admin access required" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Your role is Employee\./)).toBeInTheDocument();
  });

  it("opens the Admin page for an admin", async () => {
    signInAs("admin");
    renderAt("/admin");

    expect(await screen.findByText("The users list is built in Step 7.")).toBeInTheDocument();
    expect(screen.queryByText("Admin access required")).not.toBeInTheDocument();
  });

  it("doesn't show one user's cached data to the next user", async () => {
    signInAs("admin");
    renderAt("/chat");
    await screen.findByText("Dara Sok");

    await userEvent.click(screen.getByRole("button", { name: "Sign out" }));
    await screen.findByRole("heading", { name: "Sign in" });
    await fillSignIn("sophea.chan@company.com");

    expect(await screen.findByText("Sophea Chan")).toBeInTheDocument();
    expect(screen.queryByText("Dara Sok")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Admin" })).not.toBeInTheDocument();
  });
});
