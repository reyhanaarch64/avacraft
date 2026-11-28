const DATABASE_NAME = "avacraft-worlds";
const DATABASE_VERSION = 1;

function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB request failed"));
  });
}

function transactionComplete(transaction) {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error ?? new Error("IndexedDB transaction failed"));
    transaction.onabort = () => reject(transaction.error ?? new Error("IndexedDB transaction aborted"));
  });
}

function newId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

function randomSeed() {
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    return crypto.getRandomValues(new Uint32Array(2)).join("");
  }
  return `${Date.now()}${Math.floor(Math.random() * 1_000_000)}`;
}

export class WorldStorage {
  constructor() {
    this.databasePromise = this.#open();
  }

  async listWorlds() {
    const database = await this.databasePromise;
    const transaction = database.transaction("worlds", "readonly");
    const worlds = await requestResult(transaction.objectStore("worlds").getAll());
    await transactionComplete(transaction);
    return worlds.sort((a, b) => b.lastPlayed - a.lastPlayed);
  }

  async createWorld(name, seed, mode = "survival") {
    const database = await this.databasePromise;
    const record = {
      id: newId(),
      name: name.trim() || "new world",
      seed: seed.trim() || randomSeed(),
      createdAt: Date.now(),
      lastPlayed: Date.now(),
      mode: mode === "creative" ? "creative" : "survival",
      player: null,
      mobs: [],
      mobsSpawned: false,
    };
    const transaction = database.transaction("worlds", "readwrite");
    transaction.objectStore("worlds").add(record);
    await transactionComplete(transaction);
    return record;
  }

  async loadWorld(id) {
    const database = await this.databasePromise;
    const transaction = database.transaction(["worlds", "edits"], "readonly");
    const worldRequest = requestResult(transaction.objectStore("worlds").get(id));
    const editsRequest = requestResult(
      transaction.objectStore("edits").index("worldId").getAll(IDBKeyRange.only(id)),
    );
    const [world, edits] = await Promise.all([worldRequest, editsRequest]);
    await transactionComplete(transaction);
    if (!world) throw new Error("saved world not found");
    return { world, edits };
  }

  async saveEdit(worldId, x, y, z, blockId) {
    const database = await this.databasePromise;
    const transaction = database.transaction("edits", "readwrite");
    transaction.objectStore("edits").put({
      key: `${worldId}:${x},${y},${z}`,
      worldId,
      x,
      y,
      z,
      blockId,
    });
    await transactionComplete(transaction);
  }

  async savePlayer(worldId, player, mobs = [], mobsSpawned = true) {
    const database = await this.databasePromise;
    const transaction = database.transaction("worlds", "readwrite");
    const store = transaction.objectStore("worlds");
    const completed = transactionComplete(transaction);
    let missingWorld = false;
    const request = store.get(worldId);
    request.onsuccess = () => {
      const record = request.result;
      if (!record) {
        missingWorld = true;
        transaction.abort();
        return;
      }
      record.player = player;
      record.mobs = mobs;
      record.mobsSpawned = mobsSpawned;
      record.lastPlayed = Date.now();
      store.put(record);
    };
    try {
      await completed;
    } catch (error) {
      if (missingWorld) throw new Error("cannot save player state: world not found");
      throw error;
    }
  }

  async deleteWorld(worldId) {
    const database = await this.databasePromise;
    const transaction = database.transaction(["worlds", "edits"], "readwrite");
    transaction.objectStore("worlds").delete(worldId);
    const index = transaction.objectStore("edits").index("worldId");
    const cursorRequest = index.openCursor(IDBKeyRange.only(worldId));
    const editsDeleted = new Promise((resolve, reject) => {
      cursorRequest.onerror = () => reject(cursorRequest.error ?? new Error("couldn't find saved world edits"));
      cursorRequest.onsuccess = () => {
        const cursor = cursorRequest.result;
        if (!cursor) {
          resolve();
          return;
        }
        const deletion = cursor.delete();
        deletion.onerror = () => reject(deletion.error ?? new Error("couldn't delete saved world edit"));
        cursor.continue();
      };
    });
    await Promise.all([transactionComplete(transaction), editsDeleted]);
  }

  async #open() {
    if (!("indexedDB" in window)) throw new Error("IndexedDB isn't available in this browser.");
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains("worlds")) {
          database.createObjectStore("worlds", { keyPath: "id" });
        }
        if (!database.objectStoreNames.contains("edits")) {
          const edits = database.createObjectStore("edits", { keyPath: "key" });
          edits.createIndex("worldId", "worldId", { unique: false });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error("couldn't open IndexedDB"));
      request.onblocked = () => reject(new Error("IndexedDB upgrade is blocked by another open tab."));
    });
  }
}
