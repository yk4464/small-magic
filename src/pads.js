// Controllers: which kind one is, and the marks its buttons are shown by. A button is named by where it is, not by
// what is printed on it (south, east, west, north: the four on the right; l1, r1: the shoulders; l2, r2: the
// triggers; l3, r3: the sticks pressed; start; ls, rs: the sticks; dpad), and drawn as the pad in hand has it: a
// PlayStation pad's cross, circle, square and triangle, or another pad's A, B, X and Y.
// The marks are flat and of the game's one gold (styles: `.pb` in index.html); they take their size from the text
// they stand in.
const SHAPES = {
  south: '<path d="M5.2 5.2 L14.8 14.8 M14.8 5.2 L5.2 14.8"/>',
  east: '<circle cx="10" cy="10" r="5.4"/>',
  west: '<rect x="5" y="5" width="10" height="10"/>',
  north: '<path d="M10 4.2 L15.8 14.6 H4.2 Z"/>',
};
const NAMES = {
  ps: { l1: 'L1', r1: 'R1', l2: 'L2', r2: 'R2', l3: 'L3', r3: 'R3', start: 'Options', ls: 'Left stick', rs: 'Right stick', dpad: 'D-pad' },
  xbox: { south: 'A', east: 'B', west: 'X', north: 'Y', l1: 'LB', r1: 'RB', l2: 'LT', r2: 'RT', l3: 'LS', r3: 'RS', start: 'Menu', ls: 'Left stick', rs: 'Right stick', dpad: 'D-pad' },
};
export const KINDS = [['auto', 'by the controller'], ['ps', 'PlayStation'], ['xbox', 'Xbox']];

/** Which kind a pad is, by what it calls itself: 'ps' or 'xbox' (any other is shown as an Xbox pad: A, B, X, Y). */
export function kindOf(id = '') {
  return /054c|playstation|dualshock|dualsense|wireless controller|ps[345]/i.test(id) ? 'ps' : 'xbox';
}

/** The mark of a button, as HTML. */
export function glyph(kind, button) {
  const k = kind === 'ps' ? 'ps' : 'xbox';
  if (k === 'ps' && SHAPES[button]) return `<span class="pb pbr"><svg viewBox="0 0 20 20">${SHAPES[button]}</svg></span>`;
  const name = NAMES[k][button] ?? button;
  if (['south', 'east', 'west', 'north'].includes(button)) return `<span class="pb pbr">${name}</span>`;
  if (['ls', 'rs', 'dpad', 'start'].includes(button)) return `<span class="pb word">${name}</span>`;
  return `<span class="pb pill">${name}</span>`;
}

/** The first pad plugged in, or null. */
export function padNow() {
  return [...(navigator.getGamepads?.() ?? [])].find((p) => p && p.connected) ?? null;
}
