export interface ShareableSongInput {
  id?: string;
  title: string;
  artist: string;
  album?: string;
  streamUrl?: string;
  fileUrl?: string;
  ytVideoId?: string;
  spotifyUri?: string;
}

export interface OnlineSharePayload {
  title: string;
  text: string;
  url: string;
  clipboardText: string;
}

const MIME_EXT_MAP: Array<[RegExp, string]> = [
  [/audio\/mpeg|audio\/mp3/i, 'mp3'],
  [/audio\/mp4|audio\/aac|audio\/x-m4a/i, 'm4a'],
  [/audio\/ogg|application\/ogg/i, 'ogg'],
  [/audio\/wav|audio\/x-wav/i, 'wav'],
  [/audio\/flac/i, 'flac'],
  [/audio\/webm/i, 'webm'],
];

const URL_EXT_RE = /\.(mp3|m4a|aac|ogg|wav|flac|webm)(?:$|\?)/i;

export function sanitizeAudioFilenameBase(raw: string): string {
  const cleaned = raw
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/[\\/:*?"<>|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.slice(0, 72) || 'Aether-Track';
}

export function inferAudioExtension(mimeOrUrl?: string): string {
  const raw = (mimeOrUrl || '').trim();
  for (const [pattern, ext] of MIME_EXT_MAP) {
    if (pattern.test(raw)) return ext;
  }
  const urlMatch = URL_EXT_RE.exec(raw);
  if (urlMatch?.[1]) {
    const ext = urlMatch[1].toLowerCase();
    return ext === 'aac' ? 'm4a' : ext;
  }
  return 'mp3';
}

export function buildSafeAudioFilename(
  title: string,
  artist?: string,
  mimeOrUrl?: string
): string {
  const baseTitle = sanitizeAudioFilenameBase(title || 'Online Song');
  const baseArtist = artist ? sanitizeAudioFilenameBase(artist) : '';
  const combined =
    baseArtist && baseArtist.toLowerCase() !== baseTitle.toLowerCase()
      ? `${baseTitle} - ${baseArtist}`
      : baseTitle;
  const trimmedCombined = combined.slice(0, 84).trim() || 'Aether-Track';
  const ext = inferAudioExtension(mimeOrUrl);
  return `${trimmedCombined}.${ext}`;
}

export function getCanonicalShareUrl(input: ShareableSongInput): string {
  if (input.ytVideoId && /^[A-Za-z0-9_-]{11}$/.test(input.ytVideoId.trim())) {
    return `https://www.youtube.com/watch?v=${encodeURIComponent(input.ytVideoId.trim())}`;
  }
  if (input.spotifyUri) {
    const match = /^spotify:track:([A-Za-z0-9]{10,40})$/.exec(input.spotifyUri.trim());
    if (match?.[1]) {
      return `https://open.spotify.com/track/${encodeURIComponent(match[1])}`;
    }
  }
  const candidate = (input.streamUrl || input.fileUrl || '').trim();
  if (candidate) {
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.toString();
      }
    } catch {
      // Ignore malformed stream URL
    }
  }
  return '';
}

export function getDirectDownloadableUrl(
  input: Pick<ShareableSongInput, 'streamUrl' | 'fileUrl' | 'ytVideoId' | 'spotifyUri'>
): string | null {
  if (input.ytVideoId || input.spotifyUri) {
    return null;
  }
  const candidate = (input.streamUrl || input.fileUrl || '').trim();
  if (!candidate) return null;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

export function buildOnlineTrackSharePayload(input: ShareableSongInput): OnlineSharePayload {
  const title = (input.title || 'Online Track').trim();
  const artist = (input.artist || 'Unknown Artist').trim();
  const albumPart = input.album ? ` (${input.album.trim()})` : '';
  const url = getCanonicalShareUrl(input);
  const text = `Listen to "${title}" by ${artist}${albumPart}`;
  const clipboardText = url ? `${title} — ${artist}\n${url}` : `${title} — ${artist}`;

  return {
    title: `${title} — ${artist}`,
    text,
    url,
    clipboardText,
  };
}

async function copyTextSafely(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to execCommand copy fallback
  }

  if (typeof document === 'undefined') return false;
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export async function shareOnlineTrack(
  input: ShareableSongInput
): Promise<{ ok: boolean; method: 'native' | 'clipboard' | 'none'; message: string; shareUrl: string }> {
  const payload = buildOnlineTrackSharePayload(input);
  const copyTarget = payload.url || payload.clipboardText;

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({
        title: payload.title,
        text: payload.text,
        ...(payload.url ? { url: payload.url } : {}),
      });
      return {
        ok: true,
        method: 'native',
        message: `Shared "${input.title}"`,
        shareUrl: payload.url,
      };
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') {
        return {
          ok: false,
          method: 'none',
          message: 'Share cancelled',
          shareUrl: payload.url,
        };
      }
      // Fall back cleanly to clipboard copy when native share is blocked (e.g., iframe restriction)
    }
  }

  const copied = await copyTextSafely(copyTarget);
  if (copied) {
    return {
      ok: true,
      method: 'clipboard',
      message: payload.url
        ? `Copied share link for "${input.title}"`
        : `Copied song info for "${input.title}"`,
      shareUrl: payload.url,
    };
  }

  return {
    ok: false,
    method: 'none',
    message: 'Unable to copy share link in this browser context',
    shareUrl: payload.url,
  };
}

export async function downloadOnlineAudioFile(
  streamUrl: string,
  title: string,
  artist?: string
): Promise<{ ok: boolean; filename?: string; error?: string }> {
  const params = new URLSearchParams({
    url: streamUrl,
    title: title || 'Online Track',
    ...(artist ? { artist } : {}),
  });

  try {
    const res = await fetch(`/api/online/download?${params.toString()}`);
    if (!res.ok) {
      const errData = (await res.json().catch(() => ({}))) as { error?: string };
      return {
        ok: false,
        error: errData.error || `Download failed (HTTP ${res.status})`,
      };
    }

    const blob = await res.blob();
    if (!blob || blob.size === 0) {
      return { ok: false, error: 'Received an empty audio file from the source.' };
    }

    const mimeOrUrl = res.headers.get('content-type') || streamUrl;
    const filename = buildSafeAudioFilename(title, artist, mimeOrUrl);
    const objectUrl = URL.createObjectURL(blob);

    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = filename;
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 15000);

    return { ok: true, filename };
  } catch {
    return {
      ok: false,
      error: 'Could not reach the audio host to download this song.',
    };
  }
}
