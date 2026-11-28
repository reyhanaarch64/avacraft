import { Game } from "./game/game.js";
import { Input } from "./platform/input.js";
import { loadSettings, saveSettings } from "./platform/settings.js";
import { loadPacks } from "./platform/pack-loader.js";
import { SoundSystem } from "./platform/sound-system.js";
import { WorldStorage } from "./platform/storage.js";
import { Renderer } from "./render/renderer.js";
import { HUD } from "./ui/hud.js";
import { Menu } from "./ui/menu.js";

const hud = new HUD();
const canvas = document.querySelector("#world");
const menuShell = document.querySelector("#menu-shell");
const gameUI = document.querySelector("#game-ui");
let settings;
let packs;
let renderer;
let storage;
let menu;
let input;
let activeGame = null;
const sounds = new SoundSystem();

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
  packs = await loadPacks();
  document.addEventListener("pointerdown", () => {
    sounds.unlock().catch((error) => hud.showError(error));
  }, { once: true });
  renderer = new Renderer(canvas, settings);
  await renderer.loadAssets(packs.resources.textures.terrain.startsWith("/")
    ? packs.resources.textures.terrain
    : `/resource_pack/${packs.resources.textures.terrain}`);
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
    place: document.querySelector("#place"),
    jump: document.querySelector("#jump"),
  }, (index) => {
    activeGame?.player.selectSlot(index);
    if (activeGame) hud.renderHotbar(activeGame.player, packs.items);
  });
  input.setSettings(settings);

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
  document.querySelector("#creative-blocks-button").addEventListener("click", () => {
    creativeBlocksPanel.hidden = !creativeBlocksPanel.hidden;
    craftingPanel.hidden = true;
  });
  document.querySelector("#creative-block-list").addEventListener("click", (event) => {
    const blockButton = event.target.closest("[data-creative-block]");
    if (!blockButton || !activeGame) return;
    activeGame.player.selectCreativeBlock(Number(blockButton.dataset.creativeBlock));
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
        );
        hud.update(activeGame.player, activeGame.world, dt, packs);
      } catch (error) {
        hud.showError(error);
      }
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
} catch (error) {
  hud.showError(error);
}
