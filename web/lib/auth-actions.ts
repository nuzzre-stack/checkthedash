"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { safeNext } from "@/lib/paths";
import { siteUrl } from "@/lib/site";
import type { FormState } from "@/components/FormMessage";

const email = z.string().trim().toLowerCase().email("Enter a valid email address.").max(254);
const password = z.string().min(10, "Use at least 10 characters for your password.").max(200);

function firstError(e: z.ZodError): string {
  return e.issues[0]?.message ?? "Please check the form.";
}

export async function signUp(_: FormState, form: FormData): Promise<FormState> {
  const parsed = z
    .object({ name: z.string().trim().min(1, "Enter your name.").max(60), email, password })
    .safeParse({ name: form.get("name"), email: form.get("email"), password: form.get("password") });
  if (!parsed.success) return { error: firstError(parsed.error) };

  const supabase = await createClient();
  const { error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { display_name: parsed.data.name },
      emailRedirectTo: `${await siteUrl()}/auth/confirm?next=/two-step/setup`,
    },
  });
  if (error) {
    if (error.code === "weak_password") return { error: "That password is too easy to guess. Try a longer one." };
    if (error.code === "over_email_send_rate_limit") return { error: "Too many emails sent. Please try again in an hour." };
    return { error: "We couldn't create your account. Please try again." };
  }
  // Same message whether or not the email was already registered, so the form can't be used to look up who has an account.
  return { notice: "Check your email for a link to confirm your address. The link opens the next step." };
}

export async function signIn(_: FormState, form: FormData): Promise<FormState> {
  const parsed = z.object({ email, password: z.string().min(1, "Enter your password.").max(200) })
    .safeParse({ email: form.get("email"), password: form.get("password") });
  if (!parsed.success) return { error: firstError(parsed.error) };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    if (error.code === "email_not_confirmed") return { error: "Please confirm your email first. Look for our email in your inbox." };
    return { error: "That email and password don't match." };
  }
  // /home sends the visitor on to two-step sign-in when needed.
  redirect(safeNext(form.get("next")));
}

export async function sendPasswordReset(_: FormState, form: FormData): Promise<FormState> {
  const parsed = email.safeParse(form.get("email"));
  if (!parsed.success) return { error: firstError(parsed.error) };
  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(parsed.data, {
    redirectTo: `${await siteUrl()}/auth/confirm?next=/reset-password`,
  });
  return { notice: "If that email has an account, a reset link is on its way." };
}

export async function setNewPassword(_: FormState, form: FormData): Promise<FormState> {
  const parsed = z.object({ password, confirm: z.string() })
    .refine((d) => d.password === d.confirm, "The two passwords don't match.")
    .safeParse({ password: form.get("password"), confirm: form.get("confirm") });
  if (!parsed.success) return { error: firstError(parsed.error) };
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    if (error.code === "same_password") return { error: "Choose a password you haven't used here before." };
    return { error: "We couldn't change your password. Open the link from your email again." };
  }
  redirect("/home");
}

/** Starts two-step setup: returns a QR code for an authenticator app. */
export async function startTwoStepSetup(): Promise<{ factorId: string; qr: string; secret: string } | { error: string }> {
  const supabase = await createClient();
  const { data: list } = await supabase.auth.mfa.listFactors();
  // Clear half-finished setups (for example, the page was reloaded) so they don't pile up.
  for (const f of list?.all ?? []) {
    if (f.factor_type === "totp" && f.status === "unverified") await supabase.auth.mfa.unenroll({ factorId: f.id });
  }
  if ((list?.totp ?? []).some((f) => f.status === "verified")) return { error: "Two-step sign-in is already set up." };
  const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: `Authenticator ${Date.now()}` });
  if (error || !data) return { error: "We couldn't start two-step setup. Please reload the page." };
  return { factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret };
}

const code = z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code from your authenticator app.");

/** Checks a 6-digit code: finishes setup, or completes sign-in. */
export async function verifyTwoStep(_: FormState, form: FormData): Promise<FormState> {
  const parsed = code.safeParse(form.get("code"));
  if (!parsed.success) return { error: firstError(parsed.error) };
  const supabase = await createClient();

  let factorId = typeof form.get("factorId") === "string" ? String(form.get("factorId")) : "";
  if (!factorId) {
    const { data } = await supabase.auth.mfa.listFactors();
    factorId = data?.totp.find((f) => f.status === "verified")?.id ?? "";
  }
  if (!factorId) return { error: "Two-step sign-in isn't set up yet." };

  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: parsed.data });
  if (error) return { error: "That code didn't work. Codes change every 30 seconds, so try the newest one." };
  redirect(safeNext(form.get("next")));
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/sign-in");
}
