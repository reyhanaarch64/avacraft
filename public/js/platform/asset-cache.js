import { ASSET_VERSION } from "./asset-version.js";

const DATABASE_NAME = "avacraft-assets";
const DATABASE_VERSION = 1;
const STORE_NAME = "assets";
let databasePromise;

function openDatabase() {
  databasePromise ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) {
        request.result.createObjectStore(STORE_NAME, { keyPath: "key" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("couldn't open resource cache"));
    request.onblocked = () => reject(new Error("resource cache upgrade is blocked by another tab"));
  });
  return databasePromise;
}

function assetKey(path) {
  return `${ASSET_VERSION}:${new URL(path, location.href).pathname}`;
}

async function readAsset(key) {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readonly");
    const request = transaction.objectStore(STORE_NAME).get(key);
    request.onsuccess = () => resolve(request.result ?? null);
    request.onerror = () => reject(request.error ?? new Error("couldn't read cached resource"));
  });
}

async function writeAsset(record) {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readwrite");
    transaction.objectStore(STORE_NAME).put(record);
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error ?? new Error("couldn't save downloaded resource"));
    transaction.onabort = () => reject(transaction.error ?? new Error("resource cache write was aborted"));
  });
}

export async function fetchAsset(path) {
  const key = assetKey(path);
  const cached = await readAsset(key);
  if (cached) {
    return new Response(cached.body, {
      status: 200,
      headers: { "Content-Type": cached.contentType },
    });
  }

  const response = await fetch(path);
  if (!response.ok) throw new Error(`resource download failed: ${path} (${response.status})`);
  const body = await response.arrayBuffer();
  const contentType = response.headers.get("Content-Type") ?? "application/octet-stream";
  await writeAsset({ key, body, contentType, savedAt: Date.now() });
  return new Response(body, { status: 200, headers: { "Content-Type": contentType } });
}

export async function requestAssetPersistence() {
  if (!navigator.storage?.persist) return false;
  try {
    return await navigator.storage.persist();
  } catch (error) {
    console.warn("persistent browser storage isn't available", error);
    return false;
  }
}

async function readJSON(path) {
  const response = await fetchAsset(path);
  return response.json();
}

export async function downloadGameAssets(onProgress = () => {}) {
  onProgress({ completed: 0, total: 0, path: null });
  const resourceManifest = await readJSON("/resource_pack/manifest.json");
  const behaviorManifest = await readJSON("/behavior_pack/manifest.json");
  const [blocks, items] = await Promise.all([
    readJSON(`/resource_pack/${resourceManifest.blocks}`),
    readJSON(`/resource_pack/${resourceManifest.items}`),
  ]);
  const paths = new Set([
    "/resource_pack/manifest.json",
    "/behavior_pack/manifest.json",
    `/resource_pack/${resourceManifest.blocks}`,
    `/resource_pack/${resourceManifest.items}`,
    `/resource_pack/${resourceManifest.recipes}`,
    `/resource_pack/${resourceManifest.textures.terrain}`,
  ]);

  for (const tile of blocks.texture_tiles) {
    paths.add(`/resource_pack/${resourceManifest.textures.tiles}/${encodeURIComponent(tile.name)}.png`);
  }
  for (const id of Object.keys(items.items)) {
    paths.add(`/resource_pack/items/${encodeURIComponent(id)}.png`);
  }
  for (const block of blocks.blocks) {
    if (block.model) paths.add(`/resource_pack/${block.model}`);
  }
  for (const name of behaviorManifest.entities) {
    paths.add(`/behavior_pack/entity/${name}.json`);
    const references = resourceManifest.entities[name];
    if (!references) throw new Error(`resource pack is missing entity "${name}"`);
    paths.add(`/resource_pack/${references.model}`);
    paths.add(`/resource_pack/${references.animation}`);
  }

  const files = [...paths];
  let completed = 0;
  for (const path of files) {
    await fetchAsset(path);
    completed += 1;
    onProgress({ completed, total: files.length, path });
  }
}
