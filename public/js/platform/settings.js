const STORAGE_KEY = "avacraft-settings-v1";

export const DEFAULT_SETTINGS = Object.freeze({
  quality: "low",
  renderDistance: 2,
  cameraMode: "first",
  shadows: false,
  lookSensitivity: 1,
  invertLook: false,
});

export function loadSettings() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (!saved) return { ...DEFAULT_SETTINGS };
  let parsed;
  try {
    parsed = JSON.parse(saved);
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
  return {
    quality: ["low", "medium", "high", "realistic"].includes(parsed.quality)
      ? parsed.quality
      : DEFAULT_SETTINGS.quality,
    renderDistance: [2, 3, 4, 5, 6, 7, 8].includes(Number(parsed.renderDistance))
      ? Number(parsed.renderDistance)
      : DEFAULT_SETTINGS.renderDistance,
    cameraMode: ["first", "third-back", "third-front"].includes(parsed.cameraMode)
      ? parsed.cameraMode
      : DEFAULT_SETTINGS.cameraMode,
    shadows: parsed.shadows === true,
    lookSensitivity: Number.isFinite(parsed.lookSensitivity)
      ? Math.min(2.5, Math.max(0.3, parsed.lookSensitivity))
      : DEFAULT_SETTINGS.lookSensitivity,
    invertLook: parsed.invertLook === true,
  };
}

export function saveSettings(settings) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
}
