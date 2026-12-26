export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function normalizePhoneForUri(phone: string): string {
  const cleaned = (phone || '').replace(/[^\d+]/g, '');
  if (!cleaned) return '';
  if (cleaned.startsWith('+')) return cleaned;
  const digits = cleaned.replace(/^0+/, '');
  if (/^\d{10}$/.test(digits)) return `+91${digits}`;
  return digits;
}

export function buildTelHref(phone: string): string {
  const normalized = normalizePhoneForUri(phone);
  return normalized ? `tel:${normalized}` : '';
}

export function buildSmsHref(phone: string, body: string): string {
  const normalized = normalizePhoneForUri(phone);
  if (!normalized) return '';
  const isIos = typeof navigator !== 'undefined' && /iPad|iPhone|iPod/i.test(navigator.userAgent);
  const sep = isIos ? '&' : '?';
  return `sms:${normalized}${sep}body=${encodeURIComponent(body)}`;
}

export function buildWhatsAppHref(phone: string, body: string): string {
  const normalized = normalizePhoneForUri(phone).replace(/^\+/, '');
  if (!normalized) return '';
  return `https://wa.me/${normalized}?text=${encodeURIComponent(body)}`;
}

export function isMobileDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
}

export function buildEmergencySmsText(params: {
  userName: string;
  incidentCode: string;
  latitude: number | null;
  longitude: number | null;
  timestamp: string;
  guardianUrl?: string;
}): string {
  const locationLine =
    params.latitude !== null && params.longitude !== null
      ? `https://www.google.com/maps?q=${params.latitude.toFixed(6)},${params.longitude.toFixed(6)}`
      : 'Unavailable (GPS permission denied or offline)';
  const lines = [
    'SAFEHER EMERGENCY ALERT!',
    '',
    'I need immediate assistance.',
    '',
    `Name: ${params.userName}`,
    `Emergency ID: ${params.incidentCode}`,
    `Location: ${locationLine}`,
    `Time: ${formatDateTime(params.timestamp)}`,
  ];
  if (params.guardianUrl) {
    lines.push(`Live Link: ${params.guardianUrl}`);
  }
  lines.push('', 'Please contact me immediately.');
  return lines.join('\n');
}

export function buildMailtoHref(email: string, subject: string, body: string): string {
  return `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function statusLabel(status: string): string {
  return status.replace(/_/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase());
}

export function maskPhoneNumber(phone: string): string {
  const trimmed = phone.trim();
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length < 6) return trimmed;
  const last4 = digits.slice(-4);
  const prefix = trimmed.startsWith('+') ? trimmed.slice(0, 3) : '';
  return `${prefix}••••${last4}`;
}

export function notificationStatusText(status: string, channel?: string): string {
  switch (status) {
    case 'logged_demo':
      return 'Logged (Demo Email Mode)';
    case 'confirmed':
      return 'Confirmed by Guardian';
    case 'sending':
      return 'Sending';
    case 'delivered':
      return 'Delivered';
    case 'sent':
      return channel === 'sms' ? 'Sent (SMS)' : 'Sent (In-App)';
    case 'not_configured':
      return 'Not Configured';
    case 'failed':
      return 'Failed — Use Fallback';
    case 'pending':
      return 'Pending';
    default:
      return statusLabel(status);
  }
}

export class GeolocationError extends Error {
  code: 'permission_denied' | 'unavailable' | 'timeout' | 'unsupported';
  constructor(code: 'permission_denied' | 'unavailable' | 'timeout' | 'unsupported', message: string) {
    super(message);
    this.code = code;
  }
}

function readPositionOnce(options: PositionOptions): Promise<{
  latitude: number;
  longitude: number;
  accuracy: number;
}> {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: Math.round(pos.coords.accuracy),
        });
      },
      (err) => reject(err),
      options,
    );
  });
}

export async function getBrowserPosition(timeoutMs = 12000): Promise<{
  latitude: number;
  longitude: number;
  accuracy: number;
}> {
  if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
    throw new GeolocationError('unsupported', 'Geolocation is not supported by this browser.');
  }
  try {
    return await readPositionOnce({ enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 10000 });
  } catch (err) {
    const geoErr = err as GeolocationPositionError;
    if (geoErr?.code === 1) {
      throw new GeolocationError(
        'permission_denied',
        'Location permission denied. Enable location access in your browser settings or search a location manually.',
      );
    }
    // Retry with coarse network/Wi-Fi accuracy on desktop or indoor GPS timeout
    try {
      return await readPositionOnce({ enableHighAccuracy: false, timeout: timeoutMs, maximumAge: 60000 });
    } catch (retryErr) {
      const rErr = retryErr as GeolocationPositionError;
      if (rErr?.code === 1) {
        throw new GeolocationError(
          'permission_denied',
          'Location permission denied. Enable location access in your browser settings or search a location manually.',
        );
      }
      if (rErr?.code === 2) {
        throw new GeolocationError(
          'unavailable',
          'GPS position is currently unavailable on this device. Try moving near a window or search a location manually.',
        );
      }
      if (rErr?.code === 3) {
        throw new GeolocationError(
          'timeout',
          'GPS request timed out. You can retry or search a location manually.',
        );
      }
      throw new GeolocationError('unavailable', 'Unable to read current GPS location.');
    }
  }
}
