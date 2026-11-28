const CACHE_NAME = "avacraft-pwa-v5";
const ASSET_DATABASE = "avacraft-assets";
const ASSET_DATABASE_VERSION = 1;
const ASSET_VERSION = "2026-11-28.2";
const APP_SHELL = [
  "/",
  "/manifest.webmanifest",
  "/css/game.css",
  "/js/main.js",
  "/js/core/math.js",
  "/js/entity/mob-system.js",
  "/js/entity/player.js",
  "/js/game/crafting-system.js",
  "/js/game/game.js",
  "/js/platform/input.js",
  "/js/platform/asset-cache.js",
  "/js/platform/asset-version.js",
  "/js/platform/pack-loader.js",
  "/js/platform/settings.js",
  "/js/platform/sound-system.js",
  "/js/platform/storage.js",
  "/js/render/renderer.js",
  "/js/ui/hud.js",
  "/js/ui/material-icons.js",
  "/js/ui/menu.js",
  "/js/world/block-registry.js",
  "/js/world/chunk.js",
  "/js/world/mesher.js",
  "/js/world/world.js",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(APP_SHELL);
  })());
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith((async () => {
    try {
      const response = await fetch(request);
      const pathname = new URL(request.url).pathname;
      if (response.ok && !pathname.startsWith("/resource_pack/") &&
          !pathname.startsWith("/behavior_pack/")) {
        const cache = await caches.open(CACHE_NAME);
        cache.put(request, response.clone());
      }
      return response;
    } catch (error) {
      const cached = await caches.match(request);
      if (cached) return cached;
      const asset = await readCachedAsset(new URL(request.url).pathname);
      if (asset) return asset;
      if (request.mode === "navigate") return caches.match("/");
      throw error;
    }
  })());
});

let assetDatabasePromise;
function readCachedAsset(pathname) {
  assetDatabasePromise ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(ASSET_DATABASE, ASSET_DATABASE_VERSION);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains("assets")) {
        request.result.createObjectStore("assets", { keyPath: "key" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return assetDatabasePromise.then((database) => new Promise((resolve, reject) => {
    const transaction = database.transaction("assets", "readonly");
    const request = transaction.objectStore("assets").get(`${ASSET_VERSION}:${pathname}`);
    request.onsuccess = () => {
      const record = request.result;
      resolve(record
        ? new Response(record.body, { status: 200, headers: { "Content-Type": record.contentType } })
        : null);
    };
    request.onerror = () => reject(request.error);
  })).catch(() => null);
}
