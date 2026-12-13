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
