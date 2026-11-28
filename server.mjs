import { createReadStream } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { generateTextureAtlas } from "./textures/generate-textures.mjs";

const directory = fileURLToPath(new URL("./public/", import.meta.url));
const root = resolve(directory);
const terrainTexture = resolve(root, "resource_pack/textures/terrain.png");
const blockTextureDirectory = resolve(root, "resource_pack/textures/blocks");
const port = Number.parseInt(process.env.PORT ?? "7799", 10);
const host = process.env.HOST ?? "0.0.0.0";
const contentTypes = new Map([
  [".css", "text/css; charset=utf-8"],
  [".html", "text/html; charset=utf-8"],
  [".ico", "image/x-icon"],
  [".js", "text/javascript; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
  [".png", "image/png"],
  [".svg", "image/svg+xml"],
  [".webmanifest", "application/manifest+json"],
]);

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new RangeError(`PORT must be an integer from 1 to 65535; got ${process.env.PORT}`);
}

let textureGeneration;
let textureAssetsReady = false;
async function ensureTextureAtlas(force = false) {
  if (textureAssetsReady && !force) return;
  const blocks = JSON.parse(await readFile(resolve(root, "resource_pack/blocks.json"), "utf8"));
  const items = JSON.parse(await readFile(resolve(root, "resource_pack/items.json"), "utf8"));
  const requiredFiles = [
    terrainTexture,
    ...blocks.texture_tiles.map((tile) =>
      resolve(blockTextureDirectory, `${String(tile.name).replace(/[^a-z0-9_-]/gi, "_")}.png`)),
    resolve(root, "icons/icon-192.png"),
    resolve(root, "icons/icon-512.png"),
    ...Object.keys(items.items).map((id) => resolve(root, `items/${id}.png`)),
  ];
  const missing = await Promise.all(requiredFiles.map(async (file) => {
    try {
      await stat(file);
      return false;
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      return true;
    }
  }));
  if (missing.some(Boolean)) {
    if (!textureGeneration) textureGeneration = generateTextureAtlas();
    try {
      await textureGeneration;
    } finally {
      textureGeneration = undefined;
    }
  }
  textureAssetsReady = true;
}

function sendText(response, status, message) {
  response.writeHead(status, {
    "Content-Type": "text/plain; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  response.end(message);
}

async function handleRequest(request, response) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    response.setHeader("Allow", "GET, HEAD");
    sendText(response, 405, "method not allowed");
    return;
  }

  let pathname;
  try {
    pathname = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
  } catch {
    sendText(response, 400, "bad request");
    return;
  }

  if (pathname === "/") {
    pathname = "/index.html";
  }

  const file = resolve(root, `.${pathname}`);
  if (file !== root && !file.startsWith(`${root}${sep}`)) {
    sendText(response, 403, "forbidden");
    return;
  }
  if (file === terrainTexture ||
      pathname.startsWith("/resource_pack/textures/blocks/") ||
      pathname.startsWith("/resource_pack/items/") ||
      pathname.startsWith("/icons/")) {
    try {
      await stat(file);
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      await ensureTextureAtlas(true);
    }
  }

  try {
    const metadata = await stat(file);
    if (!metadata.isFile()) {
      sendText(response, 404, "not found");
      return;
    }

    response.writeHead(200, {
      "Content-Length": metadata.size,
      "Content-Type": contentTypes.get(extname(file)) ?? "application/octet-stream",
      "Cache-Control": "no-cache",
      "Content-Security-Policy":
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
    });

    if (request.method === "HEAD") {
      response.end();
      return;
    }

    const stream = createReadStream(file);
    stream.on("error", (error) => {
      console.error(`failed to read ${file}:`, error);
      if (!response.headersSent) {
        sendText(response, 500, "internal server error");
      } else {
        response.destroy(error);
      }
    });
    stream.pipe(response);
  } catch (error) {
    if (error.code === "ENOENT" || error.code === "ENOTDIR") {
      sendText(response, 404, "not found");
      return;
    }
    throw error;
  }
}

const server = createServer((request, response) => {
  handleRequest(request, response).catch((error) => {
    console.error("request failed:", error);
    if (!response.headersSent) {
      sendText(response, 500, "internal server error");
    } else {
      response.destroy(error);
    }
  });
});

await ensureTextureAtlas();

server.listen(port, host, () => {
  console.log(`AVACRAFT listening at http://${host}:${port}`);
});
