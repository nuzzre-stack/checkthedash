import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type Membership = { familyId: string; role: "parent" | "member"; personId: string | null };

export type Viewer = {
  userId: string;
  email: string;
  /** "aal2" once two-step sign-in is done in this session. */
  level: "aal1" | "aal2";
  hasTwoStep: boolean;
  membership: Membership | null;
};

/** The signed-in user, or null. Reads the user from Supabase, not just the cookie. */
export async function getViewer(): Promise<Viewer | null> {
  const supabase = await createClient();
  const { data: userData } = await supabase.auth.getUser();
  const user = userData.user;
  if (!user) return null;

  const [{ data: aal }, { data: factors }, { data: member }] = await Promise.all([
    supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
    supabase.auth.mfa.listFactors(),
    // The "see your own login" policy lets this read work before two-step is done.
    supabase.from("family_members").select("family_id, role, person_id").eq("user_id", user.id).maybeSingle(),
  ]);

  return {
    userId: user.id,
    email: user.email ?? "",
    level: aal?.currentLevel === "aal2" ? "aal2" : "aal1",
    hasTwoStep: (factors?.totp ?? []).some((f) => f.status === "verified"),
    membership: member ? { familyId: member.family_id, role: member.role, personId: member.person_id } : null,
  };
}

/** Parents, and anyone starting a new family, must use two-step sign-in. */
export function needsTwoStep(v: Viewer): boolean {
  return v.membership?.role !== "member";
}

/**
 * For pages that need a fully signed-in parent: sends the visitor to sign in,
 * to set up two-step sign-in, or to enter their code, as needed.
 */
export async function requireParentViewer(here: string): Promise<Viewer> {
  const v = await getViewer();
  if (!v) redirect(`/sign-in?next=${encodeURIComponent(here)}`);
  if (needsTwoStep(v)) {
    if (!v.hasTwoStep) redirect(`/two-step/setup?next=${encodeURIComponent(here)}`);
    if (v.level !== "aal2") redirect(`/two-step?next=${encodeURIComponent(here)}`);
  }
  return v;
}
