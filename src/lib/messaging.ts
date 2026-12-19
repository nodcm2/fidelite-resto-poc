import { toWhatsAppNumber } from "./phone";

export type DispatchPayload = {
  phone: string;
  message: string;
};

/**
 * Production adapters — stubs for the POC.
 *
 * Meta WhatsApp Cloud API:
 *   POST https://graph.facebook.com/v21.0/{PHONE_NUMBER_ID}/messages
 *   Authorization: Bearer {WHATSAPP_CLOUD_TOKEN}
 *
 * Twilio SMS:
 *   POST https://api.twilio.com/2010-04-01/Accounts/{SID}/Messages.json
 *
 * Brevo SMS:
 *   POST https://api.brevo.com/v3/transactionalSMS/sms
 *
 * These functions intentionally do not send network requests. The POC uses
 * free one-click wa.me / sms: links, plus a simulated bulk send that only
 * writes campaign logs.
 */
export async function sendWhatsAppCloudApi(payload: DispatchPayload): Promise<{ ok: false; reason: string }> {
  void payload;
  return {
    ok: false,
    reason: "Adaptateur Meta WhatsApp Cloud API non branché dans ce POC.",
  };
}

export async function sendTwilioSms(payload: DispatchPayload): Promise<{ ok: false; reason: string }> {
  void payload;
  return {
    ok: false,
    reason: "Adaptateur Twilio SMS non branché dans ce POC.",
  };
}

export async function sendBrevoSms(payload: DispatchPayload): Promise<{ ok: false; reason: string }> {
  void payload;
  return {
    ok: false,
    reason: "Adaptateur Brevo SMS non branché dans ce POC.",
  };
}

export function whatsappLink(phone: string, message: string): string {
  return `https://wa.me/${toWhatsAppNumber(phone)}?text=${encodeURIComponent(message)}`;
}

export function smsLink(phone: string, message: string): string {
  return `sms:${phone}?body=${encodeURIComponent(message)}`;
}

export function renderOfferMessage(
  template: string,
  values: { prenom: string; tampons: number; offre: string },
): string {
  return template
    .replaceAll("{prenom}", values.prenom)
    .replaceAll("{tampons}", String(values.tampons))
    .replaceAll("{offre}", values.offre);
}
