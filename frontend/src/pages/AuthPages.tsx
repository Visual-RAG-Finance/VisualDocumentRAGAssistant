import { useState, type FormEvent } from "react";
import { Link, useLocation } from "react-router";

import { useAuth } from "@/auth/AuthProvider";
import { DEMO_ACCOUNTS } from "@/auth/mockAuth";
import { AuthCard } from "@/components/layout/AuthCard";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const ROLE_NAMES = { employee: "Employee", editor: "Editor", admin: "Admin" } as const;

function MockNotice() {
  return (
    <p className="rounded-lg border border-border bg-bg-panel px-3 py-2 text-xs text-muted">
      Mock sign-in for development. Passwords are not checked or saved.
    </p>
  );
}

function Field({
  label,
  ...inputProps
}: { label: string } & React.ComponentProps<typeof Input>) {
  return (
    <label className="flex flex-col gap-1 text-[13px] text-ink-soft">
      {label}
      <Input required autoComplete="off" {...inputProps} />
    </label>
  );
}

export function LoginPage() {
  const { signIn } = useAuth();
  const location = useLocation();
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = new FormData(event.currentTarget).get("email") as string;
    setError(signIn(email));
  }

  return (
    <AuthCard title="Sign in">
      <MockNotice />
      <form className="mt-2 flex flex-col gap-3" onSubmit={handleSubmit}>
        <Field label="Email" name="email" type="email" />
        <Field label="Password" type="password" />
        {error && (
          <p role="alert" className="text-[13px] text-ink">
            {error}
          </p>
        )}
        <Button type="submit" size="lg" className="w-full">
          Sign in
        </Button>
      </form>

      <h2 className="mt-3 text-xs font-semibold text-faint">Demo accounts</h2>
      <ul className="flex flex-col gap-1">
        {DEMO_ACCOUNTS.map((account) => (
          <li key={account.id}>
            <button
              type="button"
              className="flex h-8 w-full items-center justify-between rounded-md px-2 text-[13px] text-ink-soft hover:bg-bg-bubble"
              onClick={() => setError(signIn(account.email))}
            >
              <span>{account.display_name}</span>
              <span className="text-xs text-muted">
                {account.role ? ROLE_NAMES[account.role] : "No role"}
              </span>
            </button>
          </li>
        ))}
      </ul>

      <p className="mt-2 text-[13px] text-muted">
        New here?{" "}
        <Link to="/signup" state={location.state} className="text-ink underline">
          Sign up
        </Link>
      </p>
    </AuthCard>
  );
}

export function SignUpPage() {
  const { signUp } = useAuth();
  const location = useLocation();
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError(signUp(form.get("name") as string, form.get("email") as string));
  }

  return (
    <AuthCard title="Create your account">
      <MockNotice />
      <form className="mt-2 flex flex-col gap-3" onSubmit={handleSubmit}>
        <Field label="Full name" name="name" />
        <Field label="Email" name="email" type="email" />
        <Field label="Password" type="password" />
        {error && (
          <p role="alert" className="text-[13px] text-ink">
            {error}
          </p>
        )}
        <Button type="submit" size="lg" className="w-full">
          Sign up
        </Button>
      </form>
      <p className="mt-2 text-[13px] text-muted">
        Already have an account?{" "}
        <Link to="/login" state={location.state} className="text-ink underline">
          Sign in
        </Link>
      </p>
    </AuthCard>
  );
}

export function SessionExpiredPage() {
  const location = useLocation();

  return (
    <AuthCard title="Your session has expired">
      <p className="text-sm leading-[21px] text-muted">
        For your security you were signed out. Sign in again to continue where you left off.
      </p>
      <Link
        to="/login"
        state={location.state}
        className={cn(buttonVariants({ size: "lg" }), "mt-2 w-full")}
      >
        Sign in
      </Link>
    </AuthCard>
  );
}
