import { SignUpForm } from "./SignUpForm";

export default function SignUpPage() {
  return (
    <div className="narrow">
      <h1>Start your free trial</h1>
      <p className="muted">30 days free. No card needed to start.</p>
      <div className="card"><SignUpForm /></div>
      <p className="muted">Already have an account? <a href="/sign-in">Sign in</a>.</p>
    </div>
  );
}
