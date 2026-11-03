import type { Me } from "@/types/api";

// Development stand-in for Keycloak (docs/DESIGN.md section 5). Passwords are never read or saved,
// and the real backend would reject these tokens because they are not signed.

const SESSION_KEY = "mock-auth-token";
const ACCOUNTS_KEY = "mock-auth-accounts";
const SESSION_HOURS = 8;
const TOKEN_PREFIX = "mock.";

export const DEMO_ACCOUNTS: Me[] = [
  { id: "u1", display_name: "Sophea Chan", email: "sophea.chan@company.com", role: "employee" },
  { id: "u3", display_name: "Vannak Heng", email: "vannak.heng@company.com", role: "editor" },
  { id: "u2", display_name: "Dara Sok", email: "dara.sok@company.com", role: "admin" },
  { id: "u5", display_name: "Rith Mao", email: "rith.mao@company.com", role: null },
];

// Browser storage can be blocked, so a failed read or write acts as an empty store.
function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // The session then lasts only until the next page load.
  }
}

function signedUpAccounts(): Me[] {
  try {
    return JSON.parse(readStorage(ACCOUNTS_KEY) ?? "[]") as Me[];
  } catch {
    return [];
  }
}

export function findAccount(email: string): Me | null {
  const normalized = email.trim().toLowerCase();
  const accounts = [...DEMO_ACCOUNTS, ...signedUpAccounts()];
  return accounts.find((account) => account.email === normalized) ?? null;
}

// New accounts are employees. In the real system, roles are assigned in Keycloak.
export function createAccount(displayName: string, email: string): Me {
  const account: Me = {
    id: `signed-up-${Date.now()}`,
    display_name: displayName.trim(),
    email: email.trim().toLowerCase(),
    role: "employee",
  };
  writeStorage(ACCOUNTS_KEY, JSON.stringify([...signedUpAccounts(), account]));
  return account;
}

export function createToken(account: Me, expiresAt = Date.now() + SESSION_HOURS * 3_600_000): string {
  return TOKEN_PREFIX + btoa(encodeURIComponent(JSON.stringify({ account, expiresAt })));
}

/** Returns the account in a mock token, or null if the token is invalid or expired. */
export function readToken(token: string): Me | null {
  if (!token.startsWith(TOKEN_PREFIX)) return null;
  try {
    const payload = JSON.parse(decodeURIComponent(atob(token.slice(TOKEN_PREFIX.length)))) as {
      account: Me;
      expiresAt: number;
    };
    return payload.expiresAt > Date.now() ? payload.account : null;
  } catch {
    return null;
  }
}

export function getAccessToken(): string | null {
  return readStorage(SESSION_KEY);
}

export function saveSession(account: Me): void {
  writeStorage(SESSION_KEY, createToken(account));
}

export function clearSession(): void {
  writeStorage(SESSION_KEY, null);
}
