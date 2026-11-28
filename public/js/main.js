import { Game } from "./game/game.js";
import { Input } from "./platform/input.js";
import { loadSettings, saveSettings } from "./platform/settings.js";
import { loadPacks } from "./platform/pack-loader.js";
import { SoundSystem } from "./platform/sound-system.js";
import { WorldStorage } from "./platform/storage.js";
import { Renderer } from "./render/renderer.js";
import { HUD } from "./ui/hud.js";
import { Menu } from "./ui/menu.js";
import { hydrateMaterialIcons } from "./ui/material-icons.js";
import { downloadGameAssets, fetchAsset, requestAssetPersistence } from "./platform/asset-cache.js";

hydrateMaterialIcons();
const hud = new HUD();
const assetLoading = document.querySelector("#asset-loading");
const assetStatus = document.querySelector("#asset-status");
const assetProgressBar = document.querySelector("#asset-progress-bar");
const assetProgressLabel = document.querySelector("#asset-progress-label");
const assetMessage = document.querySelector("#asset-loading small");
document.querySelector("#asset-retry").addEventListener("click", () => window.location.reload());
const canvas = document.querySelector("#world");
const menuShell = document.querySelector("#menu-shell");
const gameUI = document.querySelector("#game-ui");
const installButton = document.querySelector("#install-button");
let settings;
let packs;
let renderer;
let storage;
let menu;
let input;
let activeGame = null;
const sounds = new SoundSystem();
let installPrompt = null;

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  installPrompt = event;
  installButton.hidden = false;
});
window.addEventListener("appinstalled", () => {
  installPrompt = null;
  installButton.hidden = true;
});
installButton.addEventListener("click", async () => {
  if (!installPrompt) return;
  const prompt = installPrompt;
  installPrompt = null;
  installButton.hidden = true;
  await prompt.prompt();
  await prompt.userChoice;
});

function refreshInventory() {
  if (!activeGame || !packs) return;
  hud.renderInventory(
    activeGame.player,
    packs,
    (recipe) => activeGame.canCraft(recipe),
    activeGame.hasStation("crafting_table"),
  );
  hud.renderHotbar(activeGame.player, packs.items);
}

async function startWorld(worldId) {
  menu.showError("");
  hud.beginWorldLoad();
  try {
    const { world, edits } = await storage.loadWorld(worldId);
    activeGame = new Game(world, edits, settings, storage, hud, packs, sounds);
    canvas.classList.remove("hidden");
    gameUI.hidden = false;
    menuShell.hidden = true;
    document.querySelector("#pause-screen").hidden = true;
    input.reset();
    hud.renderHotbar(activeGame.player, packs.items);
    refreshInventory();
  } catch (error) {
    menu.showError(error);
    hud.cancelWorldLoad();
  }
}

async function returnToMenu() {
  if (activeGame) await activeGame.save();
  activeGame = null;
  input.reset();
  document.querySelector("#inventory-panel").hidden = true;
  gameUI.hidden = true;
  canvas.classList.add("hidden");
  menuShell.hidden = false;
  document.querySelector("#pause-screen").hidden = true;
  menu.showHome();
}

try {
  settings = loadSettings();
  if ("serviceWorker" in navigator && window.isSecureContext) {
    try {
      await navigator.serviceWorker.register("/service-worker.js");
      await navigator.serviceWorker.ready;
    } catch (error) {
      console.error("couldn't register offline app support", error);
    }
  }
  const persistentStorage = await requestAssetPersistence();
  await downloadGameAssets(({ completed, total, path }) => {
    const percent = total ? Math.floor(completed / total * 100) : 0;
    assetStatus.textContent = "Mengunduh sumber daya permainan...";
    assetProgressBar.style.width = `${percent}%`;
    assetProgressLabel.textContent = `${percent}% (${completed}/${total})`;
    assetMessage.textContent = path ? path.split("/").at(-1) : "Menyiapkan daftar sumber daya...";
  });
  assetStatus.textContent = "Mempersiapkan permainan...";
  assetMessage.textContent = persistentStorage
    ? "Sumber daya tersimpan di IndexedDB dan penyimpanan persisten aktif untuk mode offline."
    : "Sumber daya tersimpan di IndexedDB untuk offline. Browser mungkin menghapusnya saat ruang penyimpanan menipis.";
  assetProgressBar.style.width = "100%";
  assetProgressLabel.textContent = "100%";
  packs = await loadPacks(fetchAsset);
  hud.setTextureTiles(packs.blocks.texture_tiles);
  document.addEventListener("pointerdown", () => {
    sounds.unlock().catch((error) => hud.showError(error));
  }, { once: true });
  renderer = new Renderer(canvas, settings);
  const textureDirectory = `/resource_pack/${packs.resources.textures.tiles}`;
  await renderer.loadAssets(textureDirectory, packs.blocks.texture_tiles, fetchAsset);
  storage = new WorldStorage();
  await storage.listWorlds();
  menu = new Menu(storage, settings, {
    startWorld,
    settingsChanged: (nextSettings) => {
      settings = nextSettings;
      renderer.setSettings(settings);
      activeGame?.setSettings(settings);
      input?.setSettings(settings);
    },
    persistSettings: saveSettings,
  });
  input = new Input({
    canvas,
    hotbar: document.querySelector("#hotbar"),
    joystick: document.querySelector("#joystick"),
    mine: document.querySelector("#mine"),
    attack: document.querySelector("#attack"),
    fly: [...document.querySelectorAll("#fly-button")],
    interact: document.querySelector("#interact-button"),
    use: document.querySelector("#use-button"),
    place: document.querySelector("#place"),
    jump: document.querySelector("#jump"),
  }, (index) => {
    activeGame?.player.selectSlot(index);
    if (activeGame) hud.renderHotbar(activeGame.player, packs.items);
  });
  input.setSettings(settings);
  assetLoading.hidden = true;

  const inventoryPanel = document.querySelector("#inventory-panel");
  const craftingPanel = document.querySelector("#crafting-panel");
  const creativeBlocksPanel = document.querySelector("#creative-blocks-panel");
  const toggleInventory = () => {
    inventoryPanel.hidden = !inventoryPanel.hidden;
    if (!inventoryPanel.hidden) refreshInventory();
  };
  document.querySelector("#inventory-button").addEventListener("click", toggleInventory);
  document.querySelector("#inventory-slots").addEventListener("click", (event) => {
    const slotButton = event.target.closest("[data-slot]");
    if (!slotButton || !activeGame) return;
    const index = Number(slotButton.dataset.slot);
    const slot = activeGame.player.slots[index];
    if (index < 9 && slot?.type === "item" && packs.items[slot.id]?.food &&
        index === activeGame.player.selectedSlot) {
      if (activeGame.player.eatItem(slot.id)) hud.showMessage(`ate ${packs.items[slot.id].name}`);
    } else if (index < 9) {
      activeGame.player.selectSlot(index);
    } else {
      activeGame.player.moveSlot(index, activeGame.player.selectedSlot);
    }
    refreshInventory();
  });
  document.querySelector("#crafting-button").addEventListener("click", () => {
    craftingPanel.hidden = !craftingPanel.hidden;
    creativeBlocksPanel.hidden = true;
    refreshInventory();
  });
  document.querySelector("#crafting-launch").addEventListener("click", () => {
    inventoryPanel.hidden = false;
    craftingPanel.hidden = false;
    creativeBlocksPanel.hidden = true;
    refreshInventory();
  });
  document.querySelector("#creative-blocks-button").addEventListener("click", () => {
    creativeBlocksPanel.hidden = !creativeBlocksPanel.hidden;
    craftingPanel.hidden = true;
  });
  document.querySelector("#creative-block-list").addEventListener("click", (event) => {
    const blockButton = event.target.closest("[data-creative-block]");
    const itemButton = event.target.closest("[data-creative-item]");
    if (!activeGame || (!blockButton && !itemButton)) return;
    if (blockButton) activeGame.player.selectCreativeBlock(Number(blockButton.dataset.creativeBlock));
    else activeGame.player.selectCreativeItem(itemButton.dataset.creativeItem);
    refreshInventory();
  });
  document.querySelector("#recipe-list").addEventListener("click", (event) => {
    const recipeButton = event.target.closest("[data-recipe]");
    if (!recipeButton || !activeGame) return;
    activeGame.craft(recipeButton.dataset.recipe);
    refreshInventory();
  });
  window.addEventListener("keydown", (event) => {
    if (event.code === "KeyE" && activeGame) {
      event.preventDefault();
      toggleInventory();
    }
  });

  document.querySelector("#pause-button").addEventListener("click", () => {
    if (!activeGame) return;
    activeGame.paused = true;
    input.reset();
    inventoryPanel.hidden = true;
    document.querySelector("#pause-screen").hidden = false;
  });
  document.querySelector("#game-settings-button").addEventListener("click", () => {
    if (!activeGame) return;
    activeGame.paused = true;
    input.reset();
    inventoryPanel.hidden = true;
    menuShell.hidden = false;
    menu.showSettings(true);
  });
  document.querySelector("#resume-button").addEventListener("click", () => {
    if (!activeGame) return;
    activeGame.paused = false;
    document.querySelector("#pause-screen").hidden = true;
  });
  menu.callbacks.closeGameSettings = () => {
    menuShell.hidden = true;
    if (activeGame) activeGame.paused = false;
  };
  document.querySelector("#save-menu-button").addEventListener("click", () => {
    returnToMenu().catch((error) => hud.showError(error));
  });
  document.querySelector("#reload").addEventListener("click", () => window.location.reload());
  canvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
    hud.showError(new Error("WebGL context was lost. Reload the page to try again."));
  });
  window.addEventListener("error", (event) => hud.showError(event.error ?? event.message));
  window.addEventListener("unhandledrejection", (event) => hud.showError(event.reason));
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden" && activeGame) {
      activeGame.save().catch((error) => hud.showError(error));
    }
  });

  let previousTime = performance.now();
  function frame(now) {
    const dt = Math.min((now - previousTime) / 1000, 0.05);
    previousTime = now;
    if (activeGame) {
      try {
        activeGame.update(dt, input.consume());
        renderer.syncMeshes(activeGame.world, settings.quality === "low" ? 1 : 2);
        renderer.render(
          activeGame.world,
          activeGame.player,
          activeGame.dayTime,
          settings,
          activeGame.mobs.mobs,
          packs.entities,
          activeGame.fragments,
          activeGame.targetBlock,
        );
        hud.update(activeGame.player, activeGame.world, dt, packs, activeGame.dayTime,
          activeGame.worldDay, activeGame.targetBlock);
      } catch (error) {
        assetLoading.hidden = false;
        assetStatus.textContent = "Gagal memuat sumber daya";
        assetMessage.textContent = error instanceof Error ? error.message : String(error);
        assetProgressLabel.textContent = "Unduhan belum selesai";
        document.querySelector("#asset-retry").hidden = false;
        console.error(error);
      }
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
} catch (error) {
  hud.showError(error);
}
