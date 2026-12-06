import { SignInForm } from "./SignInForm";

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string; link?: string }> }) {
  const { next, link } = await searchParams;
  return (
    <div className="narrow">
      <h1>Sign in</h1>
      {link === "expired" && <p className="error">That email link has expired or was already used. Sign in, or ask for a new link.</p>}
      <div className="card"><SignInForm next={next ?? ""} /></div>
      <p className="muted">New here? <a href="/sign-up">Start your 30-day free trial</a>.</p>
    </div>
  );
}
