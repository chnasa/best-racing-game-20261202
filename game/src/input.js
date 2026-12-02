// Keyboard + pointer input for CORAL COAST GP. One shared state object;
// the game loop polls it every frame, so a press answers on the same frame.

export function createInput() {
  const keys = {
    up: false,
    down: false,
    left: false,
    right: false,
    drift: false,
  };
  const state = {
    keys,
    // Edge-triggered actions, consumed by main.js once per press.
    pressedEnter: false,
    pressedR: false,
    pressedM: false,
    clicked: false,
    consume(name) {
      const v = state[name];
      state[name] = false;
      return v;
    },
  };
  const down = (e) => {
    switch (e.code) {
      case 'ArrowUp':
      case 'KeyW':
        keys.up = true;
        e.preventDefault();
        break;
      case 'ArrowDown':
      case 'KeyS':
        keys.down = true;
        e.preventDefault();
        break;
      case 'ArrowLeft':
      case 'KeyA':
        keys.left = true;
        e.preventDefault();
        break;
      case 'ArrowRight':
      case 'KeyD':
        keys.right = true;
        e.preventDefault();
        break;
      case 'Space':
        keys.drift = true;
        e.preventDefault();
        break;
      case 'Enter':
        state.pressedEnter = true;
        break;
      case 'KeyR':
        state.pressedR = true;
        break;
      case 'KeyM':
        state.pressedM = true;
        break;
      default:
        break;
    }
  };
  const up = (e) => {
    switch (e.code) {
      case 'ArrowUp':
      case 'KeyW':
        keys.up = false;
        break;
      case 'ArrowDown':
      case 'KeyS':
        keys.down = false;
        break;
      case 'ArrowLeft':
      case 'KeyA':
        keys.left = false;
        break;
      case 'ArrowRight':
      case 'KeyD':
        keys.right = false;
        break;
      case 'Space':
        keys.drift = false;
        break;
      default:
        break;
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', () => {
      keys.up = keys.down = keys.left = keys.right = keys.drift = false;
    });
  }
  return state;
}

// Pointer: a click/tap on the canvas starts the race or restarts it.
export function attachPointer(canvas, state) {
  canvas.addEventListener('pointerdown', () => {
    state.clicked = true;
  });
}
