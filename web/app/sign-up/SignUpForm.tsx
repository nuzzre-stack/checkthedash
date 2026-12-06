"use client";
import { useActionState } from "react";
import { signUp } from "@/lib/auth-actions";
import { FormMessage } from "@/components/FormMessage";
import { SubmitButton } from "@/components/SubmitButton";

export function SignUpForm() {
  const [state, action] = useActionState(signUp, {});
  if (state.notice) return <FormMessage state={state} />;
  return (
    <form action={action} className="stack">
      <label>Your name<input name="name" autoComplete="name" maxLength={60} required /></label>
      <label>Email<input name="email" type="email" autoComplete="email" required /></label>
      <label>
        Password
        <input name="password" type="password" autoComplete="new-password" minLength={10} required />
      </label>
      <p className="muted">At least 10 characters. Next you'll set up two-step sign-in with an authenticator app, to keep your family's papers safe.</p>
      <FormMessage state={state} />
      <SubmitButton>Create account</SubmitButton>
    </form>
  );
}
