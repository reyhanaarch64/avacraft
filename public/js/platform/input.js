export class Input {
  constructor(elements, onSelectSlot) {
    this.canvas = elements.canvas;
    this.joystick = elements.joystick;
    this.knob = this.joystick.querySelector(".stick-knob");
    this.keys = new Set();
    this.moveX = 0;
    this.moveY = 0;
    this.lookX = 0;
    this.lookY = 0;
    this.flightToggle = false;
    this.mine = false;
    this.attack = false;
    this.jump = false;
    this.use = false;
    this.interaction = false;
    this.place = false;
    this.lookPointer = null;
    this.lastPointer = null;
    this.joystickPointer = null;
    this.onSelectSlot = onSelectSlot;
    this.lookSensitivity = 1;
    this.invertLook = false;
    this.#attach(elements);
  }

  setSettings(settings) {
    this.lookSensitivity = settings.lookSensitivity ?? 1;
    this.invertLook = settings.invertLook === true;
  }

  consume() {
    const frame = {
      moveX: this.moveX + (this.keys.has("KeyD") ? 1 : 0) - (this.keys.has("KeyA") ? 1 : 0),
      moveY: this.moveY + (this.keys.has("KeyW") ? 1 : 0) - (this.keys.has("KeyS") ? 1 : 0),
      lookX: this.lookX,
      lookY: this.lookY,
      lookSensitivity: this.lookSensitivity,
      invertLook: this.invertLook,
      mine: this.mine || this.keys.has("KeyF"),
      attack: this.attack || this.keys.has("KeyR"),
      jump: this.jump || this.keys.has("Space"),
      sneak: this.keys.has("ShiftLeft") || this.keys.has("ShiftRight"),
      use: this.use || this.keys.has("KeyC"),
      interact: this.interaction,
      toggleFlight: this.flightToggle,
      place: this.place,
    };
    this.lookX = 0;
    this.lookY = 0;
    this.flightToggle = false;
    this.interaction = false;
    this.place = false;
    const length = Math.hypot(frame.moveX, frame.moveY);
    if (length > 1) {
      frame.moveX /= length;
      frame.moveY /= length;
    }
    return frame;
  }

  reset() {
    this.keys.clear();
    this.moveX = 0;
    this.moveY = 0;
    this.lookX = 0;
    this.lookY = 0;
    this.flightToggle = false;
    this.mine = false;
    this.attack = false;
    this.jump = false;
    this.use = false;
    this.interaction = false;
    this.place = false;
    this.lookPointer = null;
    this.lastPointer = null;
    this.joystickPointer = null;
    this.knob.style.transform = "translate(-50%, -50%)";
  }

  #attach(elements) {
    window.addEventListener("keydown", (event) => {
      if (event.code === "KeyV" && !this.keys.has(event.code)) this.flightToggle = true;
      if (event.code === "KeyG" && !this.keys.has(event.code)) this.interaction = true;
      this.keys.add(event.code);
      if (event.code.startsWith("Digit")) {
        const slot = Number(event.code.slice(5)) - 1;
        if (slot >= 0 && slot < 9) this.onSelectSlot(slot);
      }
      if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.code)) {
        event.preventDefault();
      }
    });
    window.addEventListener("keyup", (event) => this.keys.delete(event.code));
    window.addEventListener("blur", () => {
      this.keys.clear();
      this.mine = false;
      this.attack = false;
      this.jump = false;
      this.use = false;
      this.interaction = false;
      this.flightToggle = false;
      this.moveX = 0;
      this.moveY = 0;
    });

    this.canvas.addEventListener("contextmenu", (event) => event.preventDefault());
    this.canvas.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      this.canvas.setPointerCapture(event.pointerId);
      if (event.pointerType === "touch") {
        if (event.clientX > window.innerWidth * 0.42) {
          this.lookPointer = event.pointerId;
          this.lastPointer = { x: event.clientX, y: event.clientY };
        }
        return;
      }
      if (event.button === 0) this.mine = true;
      if (event.button === 2) this.place = true;
      this.lookPointer = event.pointerId;
      this.lastPointer = { x: event.clientX, y: event.clientY };
    });
    this.canvas.addEventListener("pointermove", (event) => {
      if (event.pointerId !== this.lookPointer || !this.lastPointer) return;
      this.lookX += event.clientX - this.lastPointer.x;
      this.lookY += event.clientY - this.lastPointer.y;
      this.lastPointer = { x: event.clientX, y: event.clientY };
    });
    const endPointer = (event) => {
      if (event.pointerId === this.lookPointer) {
        this.lookPointer = null;
        this.lastPointer = null;
      }
      if (event.pointerType !== "touch") this.mine = false;
    };
    this.canvas.addEventListener("pointerup", endPointer);
    this.canvas.addEventListener("pointercancel", endPointer);

    this.joystick.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      this.joystickPointer = event.pointerId;
      this.joystick.setPointerCapture(event.pointerId);
      this.#moveJoystick(event);
    });
    this.joystick.addEventListener("pointermove", (event) => {
      if (event.pointerId === this.joystickPointer) this.#moveJoystick(event);
    });
    const endStick = (event) => {
      if (event.pointerId !== this.joystickPointer) return;
      this.joystickPointer = null;
      this.moveX = 0;
      this.moveY = 0;
      this.knob.style.transform = "translate(-50%, -50%)";
    };
    this.joystick.addEventListener("pointerup", endStick);
    this.joystick.addEventListener("pointercancel", endStick);

    this.#bindHold(elements.mine, (value) => { this.mine = value; });
    this.#bindHold(elements.attack, (value) => { this.attack = value; });
    this.#bindHold(elements.jump, (value) => { this.jump = value; });
    this.#bindHold(elements.use, (value) => { this.use = value; });
    for (const element of elements.fly) {
      element.addEventListener("click", (event) => {
        event.preventDefault();
        this.flightToggle = true;
      });
    }
    elements.interact.addEventListener("click", (event) => {
      event.preventDefault();
      this.interaction = true;
    });
    elements.place.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      this.place = true;
    });
    elements.hotbar.addEventListener("click", (event) => {
      const button = event.target.closest("[data-slot]");
      if (button) this.onSelectSlot(Number(button.dataset.slot));
    });
  }

  #bindHold(element, callback) {
    element.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      element.setPointerCapture(event.pointerId);
      callback(true);
    });
    const release = () => callback(false);
    element.addEventListener("pointerup", release);
    element.addEventListener("pointercancel", release);
    element.addEventListener("lostpointercapture", release);
  }

  #moveJoystick(event) {
    const rect = this.joystick.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    const maxRadius = rect.width * 0.32;
    let dx = event.clientX - centerX;
    let dy = event.clientY - centerY;
    const length = Math.hypot(dx, dy);
    if (length > maxRadius) {
      dx = (dx / length) * maxRadius;
      dy = (dy / length) * maxRadius;
    }
    this.moveX = dx / maxRadius;
    this.moveY = -dy / maxRadius;
    this.knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
  }
}
