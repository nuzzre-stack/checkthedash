import { redirect } from "next/navigation";
import { getViewer } from "@/lib/viewer";
import { safeNext } from "@/lib/paths";
import { SetupTwoStep } from "./SetupTwoStep";

export default async function TwoStepSetupPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNext((await searchParams).next);
  const v = await getViewer();
  if (!v) redirect("/sign-in");
  if (v.hasTwoStep) redirect(`/two-step?next=${encodeURIComponent(next)}`);
  return (
    <div className="narrow">
      <h1>Set up two-step sign-in</h1>
      <p className="muted">
        Your family's documents are private, so parents sign in with a password and a 6-digit code from an
        authenticator app on your phone. Free apps that work: Google Authenticator, Microsoft Authenticator, 1Password, or
        the Passwords app on iPhone.
      </p>
      <div className="card"><SetupTwoStep next={next} /></div>
    </div>
  );
}
