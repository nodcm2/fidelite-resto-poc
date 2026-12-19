export const CARD_COOKIE = "fidelite_card";

export function cardCookieHeader(cardToken: string): string {
  const parts = [
    `${CARD_COOKIE}=${encodeURIComponent(cardToken)}`,
    "Path=/",
    "Max-Age=31536000",
    "SameSite=Lax",
    "HttpOnly",
  ];
  if (process.env.NODE_ENV === "production") {
    parts.push("Secure");
  }
  return parts.join("; ");
}

export function readCardCookie(request: Request): string | null {
  const header = request.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === CARD_COOKIE) {
      return decodeURIComponent(rest.join("="));
    }
  }
  return null;
}
