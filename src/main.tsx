import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

async function warmOfflineAppCache(): Promise<void> {
  if (!('caches' in window) || !navigator.onLine) return;
  try {
    const assetCache = await caches.open('app-static-assets');
    const urls = new Set<string>(['/manifest.webmanifest', '/pwa-192x192.png', '/pwa-512x512.png']);
    document
      .querySelectorAll('script[src], link[rel="stylesheet"][href], link[rel="icon"][href]')
      .forEach((el) => {
        const raw = el.getAttribute('src') || el.getAttribute('href');
        if (!raw) return;
        try {
          const parsed = new URL(raw, window.location.origin);
          if (
            parsed.origin === window.location.origin &&
            !parsed.pathname.startsWith('/api/') &&
            !parsed.pathname.startsWith('/auth/')
          ) {
            urls.add(parsed.href);
          }
        } catch {
          // Ignore invalid URLs
        }
      });

    if (typeof performance !== 'undefined' && typeof performance.getEntriesByType === 'function') {
      for (const entry of performance.getEntriesByType('resource')) {
        const raw = entry.name;
        if (!raw) continue;
        try {
          const parsed = new URL(raw, window.location.origin);
          if (
            parsed.origin === window.location.origin &&
            !parsed.pathname.startsWith('/api/') &&
            !parsed.pathname.startsWith('/auth/') &&
            !parsed.pathname.endsWith('sw.js')
          ) {
            urls.add(parsed.href);
          }
        } catch {
          // Ignore invalid URLs
        }
      }
    }

    await Promise.allSettled(
      Array.from(urls).map(async (url) => {
        const existing = await assetCache.match(url);
        if (!existing) {
          const res = await fetch(url);
          if (res.ok) await assetCache.put(url, res);
        }
      })
    );
  } catch {
    // Non-blocking best-effort cache warm
  }
}

if ('serviceWorker' in navigator) {
  registerSW({
    immediate: true,
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      const runWarm = () => {
        void warmOfflineAppCache();
      };
      navigator.serviceWorker.ready.then(() => {
        if (document.readyState === 'complete') {
          runWarm();
        } else {
          window.addEventListener('load', runWarm, { once: true });
        }
        window.setTimeout(runWarm, 2000);
      });
      window.addEventListener('online', () => {
        registration.update().catch(() => {});
        runWarm();
      });
    },
  });
}

createRoot(document.getElementById('root')!).render(<App />);
