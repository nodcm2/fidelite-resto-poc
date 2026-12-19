import { randomBytes, randomUUID } from "node:crypto";

export function newId(): string {
  return randomUUID();
}

export function newToken(bytes = 18): string {
  return randomBytes(bytes).toString("base64url");
}

export function newRewardCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const chunk = (length: number) =>
    Array.from(randomBytes(length), (byte) => alphabet[byte % alphabet.length]).join("");
  return `REPAS-${chunk(4)}-${chunk(4)}`;
}
