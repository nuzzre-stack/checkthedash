import { createClient } from "@/lib/supabase/server";
import { requireParentViewer } from "@/lib/viewer";
import { signOut } from "@/lib/auth-actions";
import { removePerson } from "@/lib/family-actions";
import { trialDaysLeft } from "@/lib/trial";
import { CreateFamilyForm, AddPersonForm } from "./forms";

export const metadata = { title: "Home · Check the Dash" };

const RELATIONSHIP_LABELS: Record<string, string> = {
  child: "Child", parent: "Parent", grandparent: "Grandparent", partner: "Partner", other: "Other",
};

export default async function HomePage() {
  const viewer = await requireParentViewer("/home");
  const supabase = await createClient();

  const signOutButton = (
    <form action={signOut}><button className="quiet" type="submit">Sign out</button></form>
  );

  if (!viewer.membership) {
    return (
      <div className="narrow">
        <div className="row"><h1>Welcome</h1>{signOutButton}</div>
        <p className="muted">Name your family to start your 30-day free trial. You can add a second parent and the people you look after next.</p>
        <div className="card"><CreateFamilyForm /></div>
      </div>
    );
  }

  const [{ data: family }, { data: people }] = await Promise.all([
    supabase.from("families").select("name, trial_ends_at, subscription_status").eq("id", viewer.membership.familyId).single(),
    supabase.from("people").select("id, name, relationship, birthday").order("created_at"),
  ]);

  if (viewer.membership.role === "member") {
    const me = people?.[0];
    return (
      <div>
        <div className="row"><h1>{me?.name ?? "Your page"}</h1>{signOutButton}</div>
        <p className="muted">{family?.name}. Your documents, dates and payments will show here.</p>
      </div>
    );
  }

  const daysLeft = family ? trialDaysLeft(family.trial_ends_at) : 0;
  return (
    <div>
      <div className="row"><h1>{family?.name ?? "Your family"}</h1>{signOutButton}</div>
      {family?.subscription_status === "trialing" && (
        <p className="notice">Free trial: {daysLeft} {daysLeft === 1 ? "day" : "days"} left.</p>
      )}

      <h2>People you look after</h2>
      <div className="card">
        {people && people.length > 0 ? (
          <ul className="list">
            {people.map((p) => (
              <li key={p.id}>
                <span>
                  <strong>{p.name}</strong>{" "}
                  <span className="muted">{RELATIONSHIP_LABELS[p.relationship] ?? ""}</span>
                </span>
                <form action={removePerson}>
                  <input type="hidden" name="personId" value={p.id} />
                  <button className="quiet" type="submit" aria-label={`Remove ${p.name}`}>Remove</button>
                </form>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">No one yet. Add a kid, an aging parent, or anyone whose papers and dates you keep track of.</p>
        )}
      </div>
      <div className="card"><AddPersonForm /></div>
    </div>
  );
}
