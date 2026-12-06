import { redirect } from "next/navigation";
import { getViewer } from "@/lib/viewer";
import { safeNext } from "@/lib/paths";
import { CodeForm } from "./CodeForm";

export default async function TwoStepPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNext((await searchParams).next);
  const v = await getViewer();
  if (!v) redirect("/sign-in");
  if (!v.hasTwoStep) redirect(`/two-step/setup?next=${encodeURIComponent(next)}`);
  if (v.level === "aal2") redirect(next);
  return (
    <div className="narrow">
      <h1>Enter your code</h1>
      <p className="muted">Open your authenticator app and type the 6-digit code for Check the Dash.</p>
      <div className="card"><CodeForm next={next} /></div>
    </div>
  );
}
