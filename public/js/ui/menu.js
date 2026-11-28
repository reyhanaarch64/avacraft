import { DEFAULT_SETTINGS } from "../platform/settings.js";
import { materialIcon } from "./material-icons.js";

export class Menu {
  constructor(storage, settings, callbacks) {
    this.storage = storage;
    this.settings = settings;
    this.callbacks = callbacks;
    this.homeScreen = document.querySelector("#home-screen");
    this.worldScreen = document.querySelector("#world-screen");
    this.settingsScreen = document.querySelector("#settings-screen");
    this.worldList = document.querySelector("#world-list");
    this.worldForm = document.querySelector("#new-world-form");
    this.settingsForm = document.querySelector("#settings-form");
    this.notice = document.querySelector("#menu-notice");
    this.createWorldButton = document.querySelector("#create-world-button");
    this.settingsReturnToGame = false;
    this.settingsForm.elements.renderDistance.addEventListener("input", () => this.#updateRangeLabel());
    this.settingsForm.elements.lookSensitivity.addEventListener("input", () => this.#updateSensitivityLabel());
    document.querySelectorAll("[data-settings-category]").forEach((button) => {
      button.addEventListener("click", () => this.#selectSettingsCategory(button.dataset.settingsCategory));
    });

    document.querySelector("#play-button").addEventListener("click", () => this.showWorlds());
    this.createWorldButton.addEventListener("click", () => {
      this.worldForm.hidden = false;
      this.worldForm.elements.name.focus();
    });
    document.querySelector("#settings-button").addEventListener("click", () => this.showSettings());
    document.querySelectorAll("[data-back-home]").forEach((button) => {
      button.addEventListener("click", () => {
        if (this.settingsReturnToGame) this.callbacks.closeGameSettings();
        else this.showHome();
      });
    });
    document.querySelector("#new-seed").addEventListener("click", () => {
      this.worldForm.elements.seed.value = this.#randomSeed();
    });
    this.worldForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const data = new FormData(this.worldForm);
      this.#run(() => this.storage.createWorld(
        String(data.get("name")),
        String(data.get("seed")),
        String(data.get("mode")),
      )
        .then((world) => this.callbacks.startWorld(world.id)));
    });
    this.settingsForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const data = new FormData(this.settingsForm);
      this.settings = {
        quality: String(data.get("quality")),
        renderDistance: Number(data.get("renderDistance")),
        cameraMode: String(data.get("cameraMode")),
        shadows: data.get("shadows") === "on",
        lookSensitivity: Number(data.get("lookSensitivity")),
        invertLook: data.get("invertLook") === "on",
      };
      this.callbacks.settingsChanged(this.settings);
      this.#persistSettings();
      if (this.settingsReturnToGame) this.callbacks.closeGameSettings();
      else this.showHome();
    });
    this.#fillSettings(this.settings);
  }

  showHome() {
    this.settingsReturnToGame = false;
    this.#show(this.homeScreen);
    this.notice.textContent = "";
  }

  async showWorlds() {
    this.#show(this.worldScreen);
    this.worldForm.hidden = true;
    this.notice.textContent = "";
    this.worldList.replaceChildren();
    try {
      const worlds = await this.storage.listWorlds();
      if (worlds.length === 0) {
        const empty = document.createElement("p");
        empty.className = "empty-worlds";
        empty.textContent = "no saved worlds yet";
        this.worldList.append(empty);
        return;
      }

      for (const world of worlds) {
        const row = document.createElement("article");
        row.className = "world-card";
        const details = document.createElement("button");
        details.className = "world-open";
        details.type = "button";
        const name = document.createElement("strong");
        name.textContent = world.name;
        const seed = document.createElement("span");
        seed.textContent = `seed ${world.seed}`;
        details.append(name, seed);
        details.addEventListener("click", () => this.#run(() => this.callbacks.startWorld(world.id)));

        const remove = document.createElement("button");
        remove.className = "world-delete";
        remove.type = "button";
        remove.innerHTML = materialIcon("delete");
        remove.title = "Delete world";
        remove.setAttribute("aria-label", `delete ${world.name}`);
        remove.addEventListener("click", () => this.#run(async () => {
          if (!window.confirm(`delete world "${world.name}" and its saved data?`)) return;
          await this.storage.deleteWorld(world.id);
          await this.showWorlds();
        }));
        row.append(details, remove);
        this.worldList.append(row);
      }
    } catch (error) {
      this.notice.textContent = error.message;
    }
  }

  showSettings(returnToGame = false) {
    this.settingsReturnToGame = returnToGame;
    this.#fillSettings(this.settings);
    this.#selectSettingsCategory("graphics");
    this.#show(this.settingsScreen);
    this.notice.textContent = "";
  }

  showError(error) {
    this.notice.textContent = error instanceof Error ? error.message : String(error);
  }

  #show(active) {
    for (const screen of [this.homeScreen, this.worldScreen, this.settingsScreen]) {
      screen.hidden = screen !== active;
    }
  }

  #fillSettings(settings) {
    this.settingsForm.elements.quality.value = settings.quality ?? DEFAULT_SETTINGS.quality;
    this.settingsForm.elements.renderDistance.value = String(settings.renderDistance ?? DEFAULT_SETTINGS.renderDistance);
    this.settingsForm.elements.cameraMode.value = settings.cameraMode ?? DEFAULT_SETTINGS.cameraMode;
    this.settingsForm.elements.shadows.checked = settings.shadows === true;
    this.settingsForm.elements.lookSensitivity.value =
      String(settings.lookSensitivity ?? DEFAULT_SETTINGS.lookSensitivity);
    this.settingsForm.elements.invertLook.checked = settings.invertLook === true;
    this.#updateRangeLabel();
    this.#updateSensitivityLabel();
  }

  #updateRangeLabel() {
    const distance = this.settingsForm.elements.renderDistance.value;
    document.querySelector("#distance-value").textContent = `${distance} chunks`;
  }

  #updateSensitivityLabel() {
    const sensitivity = Number(this.settingsForm.elements.lookSensitivity.value);
    document.querySelector("#sensitivity-value").textContent = `${sensitivity.toFixed(1)}×`;
  }

  #selectSettingsCategory(category) {
    for (const button of document.querySelectorAll("[data-settings-category]")) {
      button.classList.toggle("active", button.dataset.settingsCategory === category);
    }
    for (const panel of document.querySelectorAll("[data-settings-options]")) {
      panel.hidden = panel.dataset.settingsOptions !== category;
    }
  }

  #persistSettings() {
    try {
      this.callbacks.persistSettings(this.settings);
    } catch (error) {
      this.showError(error);
    }
  }

  async #run(operation) {
    this.notice.textContent = "";
    try {
      await operation();
    } catch (error) {
      this.showError(error);
    }
  }

  #randomSeed() {
    if (typeof crypto !== "undefined" && crypto.getRandomValues) {
      return crypto.getRandomValues(new Uint32Array(2)).join("");
    }
    return String(Date.now());
  }
}
