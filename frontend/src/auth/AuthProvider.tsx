import { useQueryClient } from "@tanstack/react-query";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import {
  clearSession,
  createAccount,
  findAccount,
  getAccessToken,
  readToken,
  saveSession,
} from "@/auth/mockAuth";
import { setUnauthorizedHandler } from "@/services/api";

// "anonymous" means no session on arrival, so a deep link can be restored after signing in.
// "signed-out" means the user chose to leave, so the next sign-in starts at Chat.
type AuthStatus = "anonymous" | "signed-in" | "signed-out" | "expired";

interface AuthContextValue {
  status: AuthStatus;
  /** Returns an error message, or null on success. */
  signIn: (email: string) => string | null;
  /** Returns an error message, or null on success. */
  signUp: (displayName: string, email: string) => string | null;
  signOut: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function initialStatus(): AuthStatus {
  const token = getAccessToken();
  if (!token) return "anonymous";
  return readToken(token) ? "signed-in" : "expired";
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<AuthStatus>(initialStatus);

  // Cached data belongs to one user, so it is cleared whenever the user changes.
  const endSession = useCallback(
    (nextStatus: AuthStatus) => {
      clearSession();
      queryClient.clear();
      setStatus(nextStatus);
    },
    [queryClient],
  );

  useEffect(() => {
    setUnauthorizedHandler(() => endSession("expired"));
    return () => setUnauthorizedHandler(null);
  }, [endSession]);

  const value = useMemo<AuthContextValue>(() => {
    const startSession = (account: Parameters<typeof saveSession>[0]) => {
      queryClient.clear();
      saveSession(account);
      setStatus("signed-in");
    };

    return {
      status,
      signIn: (email) => {
        const account = findAccount(email);
        if (!account) return "No account uses this email. Sign up first.";
        startSession(account);
        return null;
      },
      signUp: (displayName, email) => {
        if (findAccount(email)) return "An account already uses this email. Sign in instead.";
        startSession(createAccount(displayName, email));
        return null;
      },
      signOut: () => endSession("signed-out"),
    };
  }, [status, queryClient, endSession]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider");
  return value;
}
