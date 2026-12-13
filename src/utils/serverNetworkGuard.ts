import net from 'node:net';

const ALLOWED_PROTOCOLS = new Set(['https:', 'http:']);

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata.google.internal',
  'metadata',
  'ip6-localhost',
  'ip6-loopback',
]);

export function isBlockedIpAddress(rawIp: string): boolean {
  const cleaned = rawIp.trim().toLowerCase().replace(/^\[|\]$/g, '').split('%')[0];
  if (!cleaned) return true;

  // Handle IPv4-mapped IPv6 addresses like ::ffff:127.0.0.1
  const v4Mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(cleaned);
  if (v4Mapped?.[1]) {
    return isBlockedIpAddress(v4Mapped[1]);
  }

  const family = net.isIP(cleaned);
  if (family === 4) {
    const parts = cleaned.split('.').map((p) => Number(p));
    if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
      return true;
    }
    const [a, b] = parts;
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // 10.0.0.0/8 private
    if (a === 127) return true; // 127.0.0.0/8 loopback
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 private
    if (a === 192 && b === 168) return true; // 192.168.0.0/16 private
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
    if (a >= 224) return true; // multicast/reserved
    return false;
  }

  if (family === 6) {
    if (cleaned === '::' || cleaned === '::1') return true;
    if (cleaned.startsWith('fc') || cleaned.startsWith('fd')) return true; // unique local fc00::/7
    if (
      cleaned.startsWith('fe8') ||
      cleaned.startsWith('fe9') ||
      cleaned.startsWith('fea') ||
      cleaned.startsWith('feb')
    ) {
      return true; // link-local fe80::/10
    }
    return false;
  }

  return true;
}

export function validatePublicDownloadUrl(rawUrl: string): {
  ok: boolean;
  url?: URL;
  error?: string;
} {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed || trimmed.length > 2048) {
    return { ok: false, error: 'Missing or invalid audio download URL.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Malformed audio URL.' };
  }

  if (!ALLOWED_PROTOCOLS.has(parsed.protocol)) {
    return { ok: false, error: 'Only http:// and https:// audio URLs can be downloaded.' };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, error: 'URLs with embedded credentials are not allowed.' };
  }

  const host = parsed.hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !host ||
    BLOCKED_HOSTNAMES.has(host) ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return { ok: false, error: 'Internal or private audio hosts are not allowed.' };
  }

  if (net.isIP(host) !== 0 && isBlockedIpAddress(host)) {
    return { ok: false, error: 'Private IP addresses are not allowed.' };
  }

  return { ok: true, url: parsed };
}
