export function parseIsoDate(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return date;
}

export function ageOn(dateOfBirth: string, today = new Date()): number | null {
  const dob = parseIsoDate(dateOfBirth);
  if (!dob) return null;
  let age = today.getUTCFullYear() - dob.getUTCFullYear();
  const monthDiff = today.getUTCMonth() - dob.getUTCMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getUTCDate() < dob.getUTCDate())) {
    age -= 1;
  }
  return age;
}

export function isAtLeast18(dateOfBirth: string, today = new Date()): boolean {
  const age = ageOn(dateOfBirth, today);
  return age !== null && age >= 18;
}

export const UNDERAGE_MESSAGE =
  "Ce programme de fidélité est réservé aux personnes majeures (18 ans et plus). Nous ne pouvons pas créer de compte avec cette date de naissance.";
