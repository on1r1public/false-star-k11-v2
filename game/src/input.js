// input.js — 键盘输入：WASD 动量飞行，E 勘测，F 采集，M 星图，Q 定位，R 重开。
export function createInput() {
  const keys = new Set();
  const pressed = new Set(); // 本帧新按下的键（main.js 每帧末尾清空）
  const down = (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
    if (!keys.has(e.code)) pressed.add(e.code);
    keys.add(e.code);
  };
  const up = (e) => keys.delete(e.code);
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  return {
    get up() { return keys.has('KeyW') || keys.has('ArrowUp'); },
    get down() { return keys.has('KeyS') || keys.has('ArrowDown'); },
    get left() { return keys.has('KeyA') || keys.has('ArrowLeft'); },
    get right() { return keys.has('KeyD') || keys.has('ArrowRight'); },
    get chart() { return keys.has('KeyE'); },
    get collect() { return keys.has('KeyF'); },
    wasPressed(code) { return pressed.has(code); },
    endFrame() { pressed.clear(); },
  };
}
