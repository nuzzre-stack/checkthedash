"use client";
import { useActionState } from "react";
import { setNewPassword } from "@/lib/auth-actions";
import { FormMessage } from "@/components/FormMessage";
import { SubmitButton } from "@/components/SubmitButton";

export function NewPasswordForm() {
  const [state, action] = useActionState(setNewPassword, {});
  return (
    <form action={action} className="stack">
      <label>New password<input name="password" type="password" autoComplete="new-password" minLength={10} required /></label>
      <label>Type it again<input name="confirm" type="password" autoComplete="new-password" minLength={10} required /></label>
      <FormMessage state={state} />
      <SubmitButton>Save password</SubmitButton>
    </form>
  );
}
