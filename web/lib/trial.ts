/** Whole days left in a free trial, never below zero. */
export function trialDaysLeft(trialEndsAt: string | Date, now = new Date()): number {
  const end = typeof trialEndsAt === "string" ? new Date(trialEndsAt) : trialEndsAt;
  const ms = end.getTime() - now.getTime();
  return ms <= 0 ? 0 : Math.ceil(ms / 86_400_000);
}
