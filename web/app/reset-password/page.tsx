import { redirect } from "next/navigation";
import { getViewer } from "@/lib/viewer";
import { NewPasswordForm } from "./NewPasswordForm";

export default async function ResetPasswordPage() {
  const v = await getViewer();
  if (!v) redirect("/forgot-password");
  // With two-step on, Supabase only lets a password change after the 6-digit code.
  if (v.hasTwoStep && v.level !== "aal2") redirect("/two-step?next=/reset-password");
  return (
    <div className="narrow">
      <h1>Choose a new password</h1>
      <div className="card"><NewPasswordForm /></div>
    </div>
  );
}
