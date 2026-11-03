import { Link, NavLink } from "react-router";

import { useAuth } from "@/auth/AuthProvider";
import { ConversationItem } from "@/components/layout/ConversationItem";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useConversations, useMe } from "@/services/queries";
import type { Role } from "@/types/api";

const ROLE_LABELS: Record<Role, string> = {
  employee: "Employee",
  editor: "Editor",
  admin: "Admin",
};

function ConversationList() {
  const conversations = useConversations();

  if (conversations.isPending) {
    return <p className="px-2.5 py-2 text-[13px] text-muted">Loading…</p>;
  }
  if (conversations.isError) {
    return (
      <div className="px-2.5 py-2 text-[13px] text-muted">
        <p>Couldn't load conversations.</p>
        <button
          type="button"
          className="mt-1 text-ink underline"
          onClick={() => void conversations.refetch()}
        >
          Try again
        </button>
      </div>
    );
  }
  if (conversations.data.items.length === 0) {
    return <p className="px-2.5 py-2 text-[13px] text-muted">No conversations yet.</p>;
  }

  return (
    <ul className="flex flex-col gap-0.5">
      {conversations.data.items.map((conversation) => (
        <ConversationItem key={conversation.id} conversation={conversation} />
      ))}
    </ul>
  );
}

function NavItem({ to, label }: { to: string; label: string }) {
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        cn(
          "flex h-[34px] items-center rounded-md px-2.5 text-[13px]",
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

export function Sidebar() {
  const me = useMe();

  return (
    <aside className="flex h-full w-[260px] shrink-0 flex-col gap-5 border-r border-border bg-bg-sidebar p-4">
      <Link to="/chat" className="text-base font-semibold text-ink">
        Visual Docs
      </Link>

      <Link
        to="/chat"
        className={cn(buttonVariants({ variant: "secondary" }), "border-border")}
      >
        +&nbsp;&nbsp;New chat
      </Link>

      <nav aria-label="Recent conversations" className="flex min-h-0 flex-1 flex-col gap-0.5">
        <h2 className="text-xs font-semibold text-faint">Recent</h2>
        <div className="min-h-0 flex-1 overflow-y-auto">
          <ConversationList />
        </div>
      </nav>

      <nav aria-label="Main" className="flex flex-col gap-0.5">
        <NavItem to="/chat" label="Chat" />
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
