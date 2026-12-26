export interface SmsSendResult {
  configured: boolean;
  status: 'sent' | 'delivered' | 'failed' | 'not_configured';
  providerResponse: string;
  sid?: string | null;
}

function getTwilioConfig() {
  const accountSid = process.env.TWILIO_ACCOUNT_SID?.trim() || '';
  const authToken = process.env.TWILIO_AUTH_TOKEN?.trim() || '';
  const fromNumber = process.env.TWILIO_FROM_NUMBER?.trim() || '';

  const isPlaceholder = (v: string) =>
    !v || v.startsWith('YOUR_') || v.startsWith('MY_');

  if (isPlaceholder(accountSid) || isPlaceholder(authToken) || isPlaceholder(fromNumber)) {
    return null;
  }
  return { accountSid, authToken, fromNumber };
}

export function isSmsGatewayConfigured(): boolean {
  return getTwilioConfig() !== null;
}

function normalizePhoneNumber(phone: string): string {
  const cleaned = phone.replace(/[\s\-()]/g, '');
  if (cleaned.startsWith('+')) return cleaned;
  const countryCode = (process.env.DEFAULT_COUNTRY_CODE || '+91').trim();
  const digits = cleaned.replace(/^0+/, '');
  if (/^\d{10}$/.test(digits)) {
    return `${countryCode.startsWith('+') ? countryCode : `+${countryCode}`}${digits}`;
  }
  return cleaned;
}

export async function sendSms(to: string, body: string): Promise<SmsSendResult> {
  const recipient = normalizePhoneNumber(to);
  if (!/^\+?\d{10,15}$/.test(recipient)) {
    return {
      configured: isSmsGatewayConfigured(),
      status: 'failed',
      providerResponse: `Invalid recipient phone number: "${to}". Use a valid 10–15 digit number with country code.`,
      sid: null,
    };
  }

  const config = getTwilioConfig();
  if (!config) {
    return {
      configured: false,
      status: 'not_configured',
      providerResponse:
        'SMS Provider Not Configured (set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_FROM_NUMBER in .env). Use the Call or SMS App button above to message your contact directly.',
      sid: null,
    };
  }
  const endpoint = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(config.accountSid)}/Messages.json`;
  const authHeader = Buffer.from(`${config.accountSid}:${config.authToken}`).toString('base64');
  const form = new URLSearchParams({
    To: recipient,
    From: config.fromNumber,
    Body: body,
  });

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${authHeader}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: form.toString(),
    });
    const data = (await res.json().catch(() => ({}))) as { sid?: string; message?: string };
    if (!res.ok) {
      return {
        configured: true,
        status: 'failed',
        providerResponse: `Twilio SMS failed (${res.status}): ${data.message || 'Check your Twilio credentials and verified numbers.'}`,
      };
    }
    return {
      configured: true,
      status: 'sent',
      providerResponse: `SMS sent via Twilio to ${recipient}${data.sid ? ` (SID: ${data.sid})` : ''}.`,
      sid: data.sid || null,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Network error';
    return {
      configured: true,
      status: 'failed',
      providerResponse: `Twilio SMS error: ${msg}. Use the SMS App button as a fallback.`,
      sid: null,
    };
  }
}

export function isWhatsAppGatewayConfigured(): boolean {
  const from = process.env.TWILIO_WHATSAPP_FROM?.trim() || '';
  return getTwilioConfig() !== null && from.length > 0;
}

export async function sendWhatsApp(to: string, body: string): Promise<SmsSendResult> {
  const recipient = normalizePhoneNumber(to);
  if (!/^\+?\d{10,15}$/.test(recipient)) {
    return {
      configured: isWhatsAppGatewayConfigured(),
      status: 'failed',
      providerResponse: `Invalid WhatsApp recipient number: "${to}".`,
      sid: null,
    };
  }
  const config = getTwilioConfig();
  const rawFrom = process.env.TWILIO_WHATSAPP_FROM?.trim() || '';
  if (!config || !rawFrom) {
    return {
      configured: false,
      status: 'not_configured',
      providerResponse: 'Twilio WhatsApp not configured (set TWILIO_WHATSAPP_FROM in env).',
      sid: null,
    };
  }
  const waFrom = rawFrom.startsWith('whatsapp:') ? rawFrom : `whatsapp:${rawFrom}`;
  const waTo = recipient.startsWith('whatsapp:') ? recipient : `whatsapp:${recipient}`;
  const endpoint = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(config.accountSid)}/Messages.json`;
  const authHeader = Buffer.from(`${config.accountSid}:${config.authToken}`).toString('base64');
  const form = new URLSearchParams({
    To: waTo,
    From: waFrom,
    Body: body,
  });

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${authHeader}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: form.toString(),
    });
    const data = (await res.json().catch(() => ({}))) as { sid?: string; message?: string };
    if (!res.ok) {
      return {
        configured: true,
        status: 'failed',
        providerResponse: `Twilio WhatsApp failed (${res.status}): ${data.message || 'Check sandbox join code and number.'}`,
      };
    }
    return {
      configured: true,
      status: 'sent',
      providerResponse: `WhatsApp sent via Twilio to ${recipient}${data.sid ? ` (SID: ${data.sid})` : ''}.`,
      sid: data.sid || null,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Network error';
    return {
      configured: true,
      status: 'failed',
      providerResponse: `Twilio WhatsApp error: ${msg}.`,
      sid: null,
    };
  }
}
