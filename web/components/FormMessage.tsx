export type FormState = { error?: string; notice?: string };

export function FormMessage({ state }: { state: FormState }) {
  if (state.error) return <p className="error" role="alert">{state.error}</p>;
  if (state.notice) return <p className="notice" role="status">{state.notice}</p>;
  return null;
}
