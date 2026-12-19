const FRENCH_MOBILE = /^(?:\+33|0033|0)([67]\d{8})$/;

export function normalizePhone(input: string): string | null {
  const compact = input.replace(/[^\d+]/g, "");
  const french = compact.match(FRENCH_MOBILE);
  if (french) {
    return `+33${french[1]}`;
  }
  if (/^\+[1-9]\d{7,14}$/.test(compact)) {
    return compact;
  }
  if (/^00[1-9]\d{7,14}$/.test(compact)) {
    return `+${compact.slice(2)}`;
  }
  return null;
}

export function toWhatsAppNumber(e164: string): string {
  return e164.replace(/^\+/, "");
}

export function formatPhoneDisplay(e164: string): string {
  if (e164.startsWith("+33") && e164.length === 12) {
    const local = `0${e164.slice(3)}`;
    return local.replace(/(\d{2})(?=\d)/g, "$1 ").trim();
  }
  return e164;
}
