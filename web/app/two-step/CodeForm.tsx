"use client";
import { useActionState } from "react";
import { verifyTwoStep } from "@/lib/auth-actions";
import { FormMessage } from "@/components/FormMessage";
import { SubmitButton } from "@/components/SubmitButton";

export function CodeForm({ next }: { next: string }) {
  const [state, action] = useActionState(verifyTwoStep, {});
  return (
    <form action={action} className="stack">
      <input type="hidden" name="next" value={next} />
      <label>6-digit code<input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} autoFocus required /></label>
      <FormMessage state={state} />
      <SubmitButton>Continue</SubmitButton>
    </form>
  );
}
