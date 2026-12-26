export interface DiscordSendResult {
  configured: boolean;
  status: 'sent' | 'failed' | 'not_configured';
  providerResponse: string;
}

function getDiscordWebhookUrl(customWebhookUrl?: string): string | null {
  const custom = (customWebhookUrl || '').trim();
  if (custom.startsWith('https://')) return custom;
  const url = process.env.DISCORD_WEBHOOK_URL?.trim() || '';
  if (!url || !url.startsWith('https://')) return null;
  return url;
}

export function isDiscordConfigured(customWebhookUrl?: string): boolean {
  return getDiscordWebhookUrl(customWebhookUrl) !== null;
}

export async function sendDiscordAlert(content: string, customWebhookUrl?: string): Promise<DiscordSendResult> {
  const webhookUrl = getDiscordWebhookUrl(customWebhookUrl);
  if (!webhookUrl) {
    return {
      configured: false,
      status: 'not_configured',
      providerResponse: 'Discord Webhook not configured (set DISCORD_WEBHOOK_URL in env).',
    };
  }

  try {
    const res = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'SafeHer SOS',
        content,
      }),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      return {
        configured: true,
        status: 'failed',
        providerResponse: `Discord failed (${res.status}): ${text || 'Check DISCORD_WEBHOOK_URL.'}`,
      };
    }
    return {
      configured: true,
      status: 'sent',
      providerResponse: 'Instant emergency alert sent via Discord Webhook.',
    };
  } catch (err) {
    return {
      configured: true,
      status: 'failed',
      providerResponse: `Discord network error: ${err instanceof Error ? err.message : 'Unknown error'}`,
    };
  }
}
