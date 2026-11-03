import { Navigate, Outlet, useLocation } from "react-router";

import { useAuth } from "@/auth/AuthProvider";
import { AuthCard } from "@/components/layout/AuthCard";
import { Button } from "@/components/ui/button";
import { AdminNotAllowedPage, NoAccessPage } from "@/pages/AccessPages";
import { useMe } from "@/services/queries";

export interface ReturnState {
  from?: string;
}

function SignedInArea() {
  const me = useMe();

  if (me.isPending) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-muted">Loading…</div>
    );
  }
  if (me.isError) {
    return (
      <AuthCard title="Couldn't load your account">
        <p className="text-sm text-muted">Check your connection and try again.</p>
        <Button size="lg" className="mt-2 w-full" onClick={() => void me.refetch()}>
          Try again
        </Button>
      </AuthCard>
    );
  }
  if (!me.data.role) return <NoAccessPage email={me.data.email} />;
  return <Outlet />;
}

export function RequireAuth() {
  const { status } = useAuth();
  const location = useLocation();
  const from = location.pathname + location.search;

  if (status === "anonymous") {
    return <Navigate to="/login" replace state={{ from } satisfies ReturnState} />;
  }
  if (status === "signed-out") return <Navigate to="/login" replace />;
  if (status === "expired") {
    return <Navigate to="/session-expired" replace state={{ from } satisfies ReturnState} />;
  }
  return <SignedInArea />;
}

/** For sign-in pages: a signed-in user continues to where they were going. */
export function PublicOnly() {
  const { status } = useAuth();
  const state = useLocation().state as ReturnState | null;

  if (status === "signed-in") return <Navigate to={state?.from ?? "/chat"} replace />;
  return <Outlet />;
}

// For clarity only. The backend enforces admin access.
export function RequireAdmin() {
  const me = useMe();

  if (me.data?.role !== "admin") return <AdminNotAllowedPage role={me.data?.role ?? null} />;
  return <Outlet />;
}
