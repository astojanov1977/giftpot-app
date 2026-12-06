// Turns the target as typed ("200", "$1,250.50") into cents. Blank means no target; anything
// that is not a number becomes NaN, which the shared check then refuses.
export function parseTargetCents(text: string): number | undefined {
  const cleaned = text.replace(/[$,\s]/g, "");
  if (cleaned === "") return undefined;
  const dollars = Number(cleaned);
  return Number.isFinite(dollars) ? Math.round(dollars * 100) : Number.NaN;
}

export function formatCents(cents: number): string {
  return (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
}
