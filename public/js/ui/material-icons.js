const PATHS = Object.freeze({
  settings: "M19.14 12.94c.04-.31.06-.62.06-.94s-.02-.63-.07-.94l2.03-1.58-2-3.46-2.39.96a7.1 7.1 0 0 0-1.63-.94L14.78 3h-4l-.36 3.04c-.59.22-1.14.54-1.63.94l-2.39-.96-2 3.46 2.03 1.58a6.1 6.1 0 0 0 0 1.88L4.4 14.52l2 3.46 2.39-.96c.49.4 1.04.72 1.63.94L10.78 21h4l.36-3.04c.59-.22 1.14-.54 1.63-.94l2.39.96 2-3.46-2.02-1.58ZM12.78 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7Z",
  inventory: "M20 6h-3.17L15 4H9L7.17 6H4a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2Zm-8 12a4 4 0 1 1 0-8 4 4 0 0 1 0 8Zm0-2a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z",
  pause: "M6 5h4v14H6zm8 0h4v14h-4z",
  pickaxe: "M22 4.2 19.8 2l-5.3 5.3-2.1-2.1-2.2 2.2 2.1 2.1-8.8 8.8 2.2 2.2 8.8-8.8 2.1 2.1 2.2-2.2-2.1-2.1zM4 3l5.2 1.1L6.1 7.2 4 3zm-.9 17.9L8.3 20l-3.1-3.1-2.1 4z",
  sword: "m21.7 2.3-5.2 1.1-8.8 8.8-2.1-2.1-2.2 2.2 2.1 2.1-3.3 3.3 2.2 2.2 3.3-3.3 2.1 2.1 2.2-2.2-2.1-2.1 8.8-8.8z",
  jump: "M12 3 4 11h5v10h6V11h5z",
  fly: "M2 12 22 4l-8 18-3-7-9-3Zm10.2 1.1 1.3 3.1 3.2-7.3z",
  place: "M4 4h16v16H4zm2 2v12h12V6zm4 1h4v4h-4zm0 6h4v4h-4z",
  hammer: "M22.7 19 13.6 9.9a6 6 0 0 0-7.8-7.1L9.2 6.2 6.4 9 3 5.6a6 6 0 0 0 7.1 7.8l9.1 9.1a1.8 1.8 0 0 0 2.5-2.5Z",
  food: "M11 9H9V2H7v7H5V2H3v7a4 4 0 0 0 3 3.87V22h4v-9.13A4 4 0 0 0 13 9V2h-2v7Zm7-7v8h2v12h-4V2h2Z",
  door: "M4 2h16v20h-2V4H6v18H4V2Zm5 8h2v3H9v-3Zm6 0h2v3h-2v-3ZM2 22h20v2H2z",
  delete: "M16 9v10H8V9h8m-1.5-6h-5l-1 1H5v2h14V4h-3.5l-1-1ZM18 7H6v12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2z",
});

export function materialIcon(name) {
  const path = PATHS[name];
  if (!path) throw new RangeError(`unknown Material icon "${name}"`);
  return `<svg class="material-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${path}"/></svg>`;
}

export function hydrateMaterialIcons(root = document) {
  for (const element of root.querySelectorAll("[data-material-icon]")) {
    element.innerHTML = materialIcon(element.dataset.materialIcon);
  }
}
