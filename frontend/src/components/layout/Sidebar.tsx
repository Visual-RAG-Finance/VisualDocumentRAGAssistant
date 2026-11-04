import { Link, NavLink } from "react-router";

import { useAuth } from "@/auth/AuthProvider";
import { ChatGroups } from "@/components/layout/ChatGroups";
import { CloseSidebarButton } from "@/components/layout/SidebarContext";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useMe } from "@/services/queries";
import type { Role } from "@/types/api";

const ROLE_LABELS: Record<Role, string> = {
  employee: "Employee",
  editor: "Editor",
  admin: "Admin",
};

function NavItem({ to, label }: { to: string; label: string }) {
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        cn(
          "flex h-[34px] items-center rounded-md px-2.5 text-[13px] max-lg:h-10",
          isActive ? "bg-ink font-semibold text-white" : "text-ink-soft",
        )
      }
    >
      {label}
    </NavLink>
  );
}

function UserSummary() {
  const me = useMe();
  const { signOut } = useAuth();

  if (me.isPending) {
    return <p className="px-2.5 text-[13px] text-muted">Loading…</p>;
  }
  if (me.isError) {
    return <p className="px-2.5 text-[13px] text-muted">Couldn't load your account.</p>;
  }

  return (
    <div className="flex flex-col gap-px px-2.5">
      <span className="truncate text-[13px] text-ink">{me.data.display_name}</span>
      <span className="text-xs text-muted">
        {me.data.role ? `${ROLE_LABELS[me.data.role]}  ·  ` : ""}
        <button type="button" className="hover:text-ink" onClick={signOut}>
          Sign out
        </button>
      </span>
    </div>
  );
}

export function Sidebar({ className }: { className?: string }) {
  const me = useMe();

  return (
    <aside
      className={cn(
        "flex h-full w-[260px] shrink-0 flex-col gap-5 border-r border-border bg-bg-sidebar p-4",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <Link to="/chat" className="truncate text-base font-semibold text-ink">
          Visual Docs
        </Link>
        <CloseSidebarButton />
      </div>

      <Link
        to="/chat"
        className={cn(buttonVariants({ variant: "secondary" }), "border-border")}
      >
        +&nbsp;&nbsp;New chat
      </Link>

      <nav aria-label="Chats" className="flex min-h-0 flex-1 flex-col gap-1.5">
        <h2 className="text-xs font-semibold text-faint">Chats</h2>
        <div className="min-h-0 flex-1 overflow-y-auto">
          <ChatGroups />
        </div>
      </nav>

      <nav aria-label="Main" className="flex flex-col gap-0.5">
        <NavItem to="/documents" label="Documents" />
        {/* For clarity only. The backend enforces admin access. */}
        {me.data?.role === "admin" && <NavItem to="/admin" label="Admin" />}
      </nav>

      <div className="border-t border-border pt-5">
        <UserSummary />
      </div>
    </aside>
  );
}
