import { type EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { safeNext } from "@/lib/paths";

const OTP_TYPES: EmailOtpType[] = ["signup", "email", "recovery", "invite", "magiclink", "email_change"];

/**
 * Where links in Supabase's emails land (confirm sign-up, reset password).
 * Works with the recommended email templates (token_hash) and with Supabase's
 * default ones (code), so nothing breaks before the templates are changed.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const next = safeNext(params.get("next"));
  const tokenHash = params.get("token_hash");
  const type = params.get("type") as EmailOtpType | null;
  const code = params.get("code");
  const supabase = await createClient();

  let ok = false;
  if (tokenHash && type && OTP_TYPES.includes(type)) {
    ok = !(await supabase.auth.verifyOtp({ type, token_hash: tokenHash })).error;
  } else if (code) {
    ok = !(await supabase.auth.exchangeCodeForSession(code)).error;
  }

  const to = request.nextUrl.clone();
  to.search = "";
  if (ok) {
    const [path, query] = next.split("?");
    to.pathname = path;
    if (query) to.search = `?${query}`;
  } else {
    to.pathname = "/sign-in";
    to.searchParams.set("link", "expired");
  }
  return NextResponse.redirect(to);
}
