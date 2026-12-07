// input.js — keyboard + mouse state, with edge detection so the match logic
// can ask "was shoot just released?" instead of tracking keys itself.
export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.pressed = new Set();   // keys pressed since the last poll
    this.mouse = { x: 0, y: 0, down: false, moved: false, inside: false };
    this.mousePressed = false;  // left button pressed since last poll
    this.mouseReleased = false; // left button released since last poll
    this.anyGesture = false;

    const code = (event) => event.code;
    window.addEventListener('keydown', (event) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(event.code)) {
        event.preventDefault();
      }
      if (!event.repeat) this.pressed.add(code(event));
      this.keys.add(code(event));
      this.anyGesture = true;
    });
    window.addEventListener('keyup', (event) => this.keys.delete(code(event)));
    window.addEventListener('blur', () => { this.keys.clear(); this.mouse.down = false; });

    const toGame = (event) => {
      const rect = canvas.getBoundingClientRect();
      return {
        x: (event.clientX - rect.left) * (canvas.width / rect.width),
        y: (event.clientY - rect.top) * (canvas.height / rect.height),
      };
    };
    canvas.addEventListener('mousemove', (event) => {
      const p = toGame(event);
      this.mouse.x = p.x; this.mouse.y = p.y;
      this.mouse.moved = true; this.mouse.inside = true;
    });
    canvas.addEventListener('mousedown', (event) => {
      if (event.button !== 0) return;
      const p = toGame(event);
      this.mouse.x = p.x; this.mouse.y = p.y;
      this.mouse.down = true; this.mousePressed = true;
      this.anyGesture = true;
    });
    window.addEventListener('mouseup', (event) => {
      if (event.button !== 0) return;
      this.mouse.down = false; this.mouseReleased = true;
    });
    canvas.addEventListener('mouseleave', () => { this.mouse.inside = false; });
    canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  }

  down(...codes) { return codes.some((c) => this.keys.has(c)); }
  hit(...codes) { return codes.some((c) => this.pressed.has(c)); }

  // Movement vector from WASD or the arrow keys, normalised.
  moveVector() {
    let x = 0, y = 0;
    if (this.down('KeyA', 'ArrowLeft')) x -= 1;
    if (this.down('KeyD', 'ArrowRight')) x += 1;
    if (this.down('KeyW', 'ArrowUp')) y -= 1;
    if (this.down('KeyS', 'ArrowDown')) y += 1;
    if (x !== 0 || y !== 0) {
      const len = Math.hypot(x, y);
      x /= len; y /= len;
    }
    return { x, y };
  }

  get sprinting() { return this.down('ShiftLeft', 'ShiftRight'); }
  get charging() { return this.down('Space') || this.mouse.down; }

  // Call once per frame after the game has read the edges.
  endFrame() {
    this.pressed.clear();
    this.mousePressed = false;
    this.mouseReleased = false;
  }
}
