import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { formatDay } from "@/lib/dates";
import { useAdminUsers, usePublicConfig } from "@/services/queries";
import type { AdminUser, Role } from "@/types/api";

const ROLE_NAMES: Record<Role, string> = {
  employee: "Employee",
  editor: "Editor",
  admin: "Admin",
};

function UsersTable({ users }: { users: AdminUser[] }) {
  const headerClasses = "pr-4 pb-3 text-left text-xs font-semibold text-faint";

  return (
    <table className="w-full table-fixed border-collapse">
      <thead>
        <tr className="border-b border-border">
          <th className={headerClasses}>Name</th>
          <th className={`${headerClasses} w-[296px]`}>Email</th>
          <th className={`${headerClasses} w-[136px]`}>Role</th>
          <th className={`${headerClasses} w-[140px]`}>Last active</th>
        </tr>
      </thead>
      <tbody>
        {users.map((user) => (
          <tr key={user.id} className="h-14 border-b border-border">
            <td className="truncate pr-4 text-sm font-semibold text-ink">{user.display_name}</td>
            <td className="truncate pr-4 text-[13px] text-ink-soft">{user.email}</td>
            <td className="pr-4 text-[13px] text-ink-soft">
              {user.role ? ROLE_NAMES[user.role] : "No role"}
            </td>
            <td className="text-[13px] text-muted">
              {user.last_login_at ? formatDay(user.last_login_at) : "—"}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function AdminPage() {
  const users = useAdminUsers();
  const config = usePublicConfig();

  function renderUsers() {
    if (users.isPending) return <p className="py-8 text-center text-sm text-muted">Loading users…</p>;
    if (users.isError) {
      return (
        <div className="flex flex-col items-center gap-3 py-8">
          <p className="text-sm text-muted">Couldn't load users.</p>
          <Button variant="secondary" className="px-4" onClick={() => void users.refetch()}>
            Try again
          </Button>
        </div>
      );
    }
    if (users.data.items.length === 0) {
      return <p className="py-8 text-center text-sm text-muted">No users have signed in yet.</p>;
    }
    return <UsersTable users={users.data.items} />;
  }

  return (
    <>
      <PageHeader title="Admin" />
      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-7">
        <div className="flex min-h-12 shrink-0 items-center justify-between gap-4 rounded-[10px] border border-border bg-bg-panel px-4 py-2">
          <p className="text-[13px] text-ink-soft">
            Users and roles are managed in Keycloak. This list is read-only.
          </p>
          {config.data && (
            <a
              href={config.data.identity_admin_url}
              target="_blank"
              rel="noreferrer"
              className="shrink-0 text-[13px] font-semibold whitespace-pre text-ink hover:underline"
            >
              Open Keycloak  ↗
            </a>
          )}
        </div>
        {renderUsers()}
      </div>
    </>
  );
}
