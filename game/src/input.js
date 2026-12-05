// input.js — 键盘输入层。
// WASD / 方向键给飞船动量，E 勘测、F 采集，其余按键（G/M/Q/J/R 等）
// 由 main.js 每帧用 wasPressed 查边沿触发。状态分两层：持续按住的
// keys 与"这一帧刚按下"的 pressed，后者每帧末尾由 main.js 清空。
export function createInput() {
  const held = new Set();
  const fresh = new Set();
  const PREVENT = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '];

  window.addEventListener('keydown', (event) => {
    if (PREVENT.includes(event.key)) event.preventDefault();
    if (!held.has(event.code)) fresh.add(event.code);
    held.add(event.code);
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
  });

  const either = (codeA, codeB) => held.has(codeA) || held.has(codeB);
  return {
    get up() { return either('KeyW', 'ArrowUp'); },
    get down() { return either('KeyS', 'ArrowDown'); },
    get left() { return either('KeyA', 'ArrowLeft'); },
    get right() { return either('KeyD', 'ArrowRight'); },
    get chart() { return held.has('KeyE'); },
    get collect() { return held.has('KeyF'); },
    wasPressed(code) { return fresh.has(code); },
    endFrame() { fresh.clear(); },
  };
}
