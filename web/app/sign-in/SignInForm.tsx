"use client";
import { useActionState } from "react";
import { signIn } from "@/lib/auth-actions";
import { FormMessage } from "@/components/FormMessage";
import { SubmitButton } from "@/components/SubmitButton";

export function SignInForm({ next }: { next: string }) {
  const [state, action] = useActionState(signIn, {});
  return (
    <form action={action} className="stack">
      <input type="hidden" name="next" value={next} />
      <label>Email<input name="email" type="email" autoComplete="email" required /></label>
      <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
      <FormMessage state={state} />
      <SubmitButton>Sign in</SubmitButton>
      <a href="/forgot-password" className="muted">Forgot your password?</a>
    </form>
  );
}
