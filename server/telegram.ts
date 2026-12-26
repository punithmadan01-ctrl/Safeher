export interface TelegramSendResult {
  configured: boolean;
  status: 'sent' | 'failed' | 'not_configured';
  providerResponse: string;
}

function getTelegramConfig() {
  const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim() || '';
  const chatId = process.env.TELEGRAM_CHAT_ID?.trim() || '';
  if (!botToken || !chatId || botToken.startsWith('YOUR_') || chatId.startsWith('YOUR_')) {
    return null;
  }
  return { botToken, chatId };
}

export function isTelegramConfigured(): boolean {
  return getTelegramConfig() !== null;
}

export async function sendTelegramAlert(text: string): Promise<TelegramSendResult> {
  const config = getTelegramConfig();
  if (!config) {
    return {
      configured: false,
      status: 'not_configured',
      providerResponse: 'Telegram Bot not configured (set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID in env).',
    };
  }

  const endpoint = `https://api.telegram.org/bot${encodeURIComponent(config.botToken)}/sendMessage`;
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: config.chatId,
        text,
        disable_web_page_preview: false,
      }),
    });
    const data = (await res.json().catch(() => ({}))) as { ok?: boolean; description?: string };
    if (!res.ok || !data.ok) {
      return {
        configured: true,
        status: 'failed',
        providerResponse: `Telegram failed (${res.status}): ${data.description || 'Check TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID.'}`,
      };
    }
    return {
      configured: true,
      status: 'sent',
      providerResponse: 'Instant emergency alert sent via Telegram Bot.',
    };
  } catch (err) {
    return {
      configured: true,
      status: 'failed',
      providerResponse: `Telegram network error: ${err instanceof Error ? err.message : 'Unknown error'}`,
    };
  }
}
