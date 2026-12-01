const CACHE_NAME = "takeaways-offline-v1";

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const base = self.registration.scope;
      const cache = await caches.open(CACHE_NAME);

      try {
        const page = await fetch(base, { cache: "reload" });
        if (!page.ok) return;

        const html = await page.clone().text();
        const assets = Array.from(
          html.matchAll(/(?:src|href)=["']([^"']+\.(?:js|css))(?:\?[^"']*)?["']/g),
          (match) => new URL(match[1], base).href,
        );
        const responses = await Promise.all(
          assets.map(async (url) => {
            const response = await fetch(url);
            if (!response.ok) throw new Error("Could not cache app asset");
            return [url, response];
          }),
        );

        await Promise.all(
          responses.map(([url, response]) => cache.put(url, response)),
        );
        await cache.put(base, page);
        await cache.add(new URL("manifest.webmanifest", base));
        await cache.add(new URL("icon-180.png", base));
      } catch {
        // The app remains usable online if a browser declines offline caching.
      }

      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const requestUrl = new URL(request.url);
  const appBase = new URL(self.registration.scope);

  if (
    request.method !== "GET" ||
    requestUrl.origin !== appBase.origin ||
    !requestUrl.pathname.startsWith(appBase.pathname)
  ) {
    return;
  }

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);

      if (request.mode === "navigate") {
        try {
          const response = await fetch(request);
          if (response.ok) await cache.put(appBase.href, response.clone());
          return response;
        } catch {
          return (await cache.match(appBase.href)) || Response.error();
        }
      }

      const saved = await cache.match(request);
      if (saved) return saved;

      try {
        const response = await fetch(request);
        if (response.ok) await cache.put(request, response.clone());
        return response;
      } catch {
        return Response.error();
      }
    })(),
  );
});
