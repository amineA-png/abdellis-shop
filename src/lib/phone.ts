/** Digits only; +213 / 00213 / 213 prefix becomes a leading 0. */
export function normPhone(s: string): string {
  let d = String(s ?? "").replace(/[^\d+]/g, "");
  if (d.startsWith("+")) d = d.slice(1);
  d = d.replace(/\D/g, "");
  if (d.startsWith("00213")) d = "0" + d.slice(5);
  else if (d.startsWith("213")) d = "0" + d.slice(3);
  return d;
}

/** Algerian mobile: 05/06/07 followed by 8 digits. */
export const isMobile = (s: string): boolean => /^0[567]\d{8}$/.test(normPhone(s));

/** `+213XXXXXXXXX` (assumes a valid mobile). */
export const toE164 = (s: string): string => "+213" + normPhone(s).slice(1);
