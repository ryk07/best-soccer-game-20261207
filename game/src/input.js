// Keyboard and mouse: movement keys are held, actions are tapped, and the
// mouse aims passes and shots so a move can be pointed where it should go.

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.tapped = new Set();
    this.mouse = { x: 900, y: 360, down: false, clicked: false };
    this.enabled = true;

    window.addEventListener('keydown', (event) => {
      const key = event.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) {
        event.preventDefault();
      }
      if (!event.repeat) this.tapped.add(key);
      this.keys.add(key);
    });
    window.addEventListener('keyup', (event) => {
      this.keys.delete(event.key.toLowerCase());
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.mouse.down = false;
    });
    canvas.addEventListener('mousemove', (event) => this.trackMouse(event));
    canvas.addEventListener('mousedown', (event) => {
      this.trackMouse(event);
      this.mouse.down = true;
      this.mouse.clicked = true;
    });
    window.addEventListener('mouseup', () => {
      this.mouse.down = false;
    });
    canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  }

  trackMouse(event) {
    const rect = this.canvas.getBoundingClientRect();
    this.mouse.x = ((event.clientX - rect.left) / rect.width) * this.canvas.width;
    this.mouse.y = ((event.clientY - rect.top) / rect.height) * this.canvas.height;
  }

  // Movement vector from WASD or the arrow keys, normalised.
  moveVector() {
    let x = 0;
    let y = 0;
    if (this.keys.has('a') || this.keys.has('arrowleft')) x -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) x += 1;
    if (this.keys.has('w') || this.keys.has('arrowup')) y -= 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) y += 1;
    const len = Math.hypot(x, y);
    if (len === 0) return { x: 0, y: 0, active: false };
    return { x: x / len, y: y / len, active: true };
  }

  sprinting() {
    return this.keys.has('shift');
  }

  // True once per physical press; the tap is consumed by asking.
  pressed(...names) {
    for (const name of names) {
      if (this.tapped.has(name)) {
        this.tapped.delete(name);
        return true;
      }
    }
    return false;
  }

  held(...names) {
    return names.some((name) => this.keys.has(name));
  }

  consumeClick() {
    const was = this.mouse.clicked;
    this.mouse.clicked = false;
    return was;
  }

  endFrame() {
    this.tapped.clear();
    this.mouse.clicked = false;
  }
}
