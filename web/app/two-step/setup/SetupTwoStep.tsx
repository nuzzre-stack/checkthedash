"use client";
import { useActionState, useEffect, useState } from "react";
import { startTwoStepSetup, verifyTwoStep } from "@/lib/auth-actions";
import { FormMessage } from "@/components/FormMessage";
import { SubmitButton } from "@/components/SubmitButton";

type Setup = { factorId: string; qr: string; secret: string };

export function SetupTwoStep({ next }: { next: string }) {
  const [setup, setSetup] = useState<Setup | null>(null);
  const [loadError, setLoadError] = useState("");
  const [state, action] = useActionState(verifyTwoStep, {});

  useEffect(() => {
    let live = true;
    startTwoStepSetup().then((r) => {
      if (!live) return;
      if ("error" in r) setLoadError(r.error);
      else setSetup(r);
    });
    return () => { live = false; };
  }, []);

  if (loadError) return <p className="error">{loadError}</p>;
  if (!setup) return <p className="muted">Getting your code ready…</p>;
  return (
    <form action={action} className="stack">
      <p><strong>1.</strong> In your authenticator app, add an account and scan this code.</p>
      {/* Supabase returns the QR code as an SVG data address. */}
      <img className="qr" src={setup.qr} alt="QR code for your authenticator app" />
      <details>
        <summary className="muted">Can't scan it? Type this key instead</summary>
        <code className="secret">{setup.secret}</code>
      </details>
      <input type="hidden" name="factorId" value={setup.factorId} />
      <input type="hidden" name="next" value={next} />
      <label>
        <span><strong>2.</strong> Enter the 6-digit code the app shows</span>
        <input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} required />
      </label>
      <FormMessage state={state} />
      <SubmitButton>Turn on two-step sign-in</SubmitButton>
    </form>
  );
}
