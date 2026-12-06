"use client";
import { useActionState } from "react";
import { sendPasswordReset } from "@/lib/auth-actions";
import { FormMessage } from "@/components/FormMessage";
import { SubmitButton } from "@/components/SubmitButton";

export default function ForgotPasswordPage() {
  const [state, action] = useActionState(sendPasswordReset, {});
  return (
    <div className="narrow">
      <h1>Reset your password</h1>
      <div className="card">
        <form action={action} className="stack">
          <label>Email<input name="email" type="email" autoComplete="email" required /></label>
          <FormMessage state={state} />
          <SubmitButton>Email me a reset link</SubmitButton>
        </form>
      </div>
      <p className="muted"><a href="/sign-in">Back to sign in</a></p>
    </div>
  );
}
