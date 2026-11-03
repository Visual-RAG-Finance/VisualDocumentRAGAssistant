import { Link } from "react-router";

import { useAuth } from "@/auth/AuthProvider";
import { AuthCard } from "@/components/layout/AuthCard";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button, buttonVariants } from "@/components/ui/button";
import type { Role } from "@/types/api";

const ROLE_NAMES: Record<Role, string> = {
  employee: "Employee",
  editor: "Editor",
  admin: "Admin",
};

export function NoAccessPage({ email }: { email: string }) {
  const { signOut } = useAuth();

  return (
    <AuthCard title="No access yet">
      <p className="text-sm leading-[21px] text-muted">
        You are signed in, but your account has no role for this application. Ask your administrator
        to assign one.
      </p>
      <p className="text-xs text-muted">Signed in as {email}</p>
      <Button variant="secondary" size="lg" className="mt-2 w-full" onClick={signOut}>
        Sign out
      </Button>
    </AuthCard>
  );
}

export function AdminNotAllowedPage({ role }: { role: Role | null }) {
  return (
    <>
      <PageHeader title="Admin" />
      <div className="flex flex-1 flex-col items-center justify-center gap-2.5">
        <h2 className="text-lg font-semibold text-ink">Admin access required</h2>
        <p className="text-sm text-muted">
          Only administrators can see this page.
          {role && ` Your role is ${ROLE_NAMES[role]}.`}
        </p>
        <Link to="/chat" className={`${buttonVariants()} mt-2 px-4`}>
          Back to chat
        </Link>
      </div>
    </>
  );
}
