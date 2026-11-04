import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from "workbox-precaching";
import { NavigationRoute, registerRoute } from "workbox-routing";

// Precache the built app shell (this list is injected at build time).
precacheAndRoute(self.__WB_MANIFEST);

// Remove caches left over from older builds.
cleanupOutdatedCaches();

// Serve the app shell for every page navigation (SPA support).
registerRoute(new NavigationRoute(createHandlerBoundToURL("index.html")));

// Activate as soon as the new version has finished installing, even if an
// old tab/app window is still open.
self.skipWaiting();

// ⬇ THE AUTO-REFRESH ⬇
// As soon as this new version takes control, force every open window to reload.
// That is what makes an already-installed PWA pick up the maintenance screen
// on its very first open after a deploy, instead of showing the old cached app.
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      try {
        await self.clients.claim();
      } catch {
        /* ignore */
      }

      try {
        const windows = await self.clients.matchAll({ type: "window" });
        await Promise.all(
          windows.map((win) => {
            // Client.navigate() is not implemented in every browser (e.g. Safari/iOS).
            if (typeof win.navigate !== "function") return Promise.resolve();
            return Promise.resolve(win.navigate(win.url)).catch(() => {});
          })
        );
      } catch {
        /* ignore */
      }
    })()
  );
});
