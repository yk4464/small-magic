// How much of the meadow a machine is given.
//
// The meadow is seven million triangles a frame before a spell is cast: half a million leaves, each drawn again for
// the shadows, three quarters of a million blades of grass, and a picture half as big again as the screen's own
// points. A strong graphics card does not notice. One built into a laptop's processor takes sixty milliseconds a
// frame over it. So there are three measures of it: `high` is all of it, as it has always been; `medium` and `low`
// have a smaller picture, fewer leaves (each a little bigger, so a crown is as full), shadows that are coarser and
// made less often, and less grass (each blade a little wider).
//
// Which it is: what Settings says (Quality: low, medium, high); or, with Settings left at `auto`, what the game
// finds for itself: it begins with all of it, and in its first seconds steps down a measure each time its frames are
// long, and what it came to is kept for the next visit (main.js). The address can say too, for looking into it:
// ?q=low, ?q=medium, ?q=high; and ?qv=name:value,name:value sets single things over that (?qv=leaves:0.5,shadow:2048).
const SETS = {
  // ratio: the most points of picture to a point of screen; scale: of that, how much is drawn (the rest is stretched);
  // samples: how many times each point of the picture is sampled, for smooth edges (the leaves' edges are made of it);
  // leaves: how many of the leaves; leafSize: how much bigger each is; leafShadow: whether they cast shadows;
  // shadow: the shadow map, points across; shadowEvery: it is made every so many frames;
  // grass: how many of the blades and flowers; grassWide: how much wider each blade.
  high: { distance: 6000, ratio: 1.5, scale: 1, samples: 4, leaves: 1, leafSize: 1, leafShadow: 1, shadow: 4096, shadowEvery: 1, grass: 1, grassWide: 1 },
  medium: { distance: 6000, ratio: 1, scale: 1, samples: 4, leaves: 0.45, leafSize: 1.3, leafShadow: 1, shadow: 2048, shadowEvery: 2, grass: 0.5, grassWide: 1.35 },
  low: { distance: 6000, ratio: 1, scale: 0.75, samples: 2, leaves: 0.3, leafSize: 1.5, leafShadow: 1, shadow: 1024, shadowEvery: 3, grass: 0.3, grassWide: 1.6 },
};

/** The measures, from most to least. */
export const GRADES = ['high', 'medium', 'low'];
export const GRAPHICS = {
  distance: { text: '渲染距离', values: Array.from({ length: 58 }, (_, i) => 300 + i * 100), label: (n) => `${n} 米` },
  scale: { text: '渲染比例', values: [0.5, 0.75, 1], label: (n) => `${Math.round(n * 100)}%` },
  samples: { text: '抗锯齿', values: [0, 2, 4], label: (n) => n ? `${n}× MSAA` : '关闭' },
  shadow: { text: '阴影分辨率', values: [1024, 2048, 4096], label: (n) => `${n}²` },
  leaves: { text: '树叶密度', values: [0.3, 0.45, 1], label: (n) => `${Math.round(n * 100)}%` },
  grass: { text: '草花密度', values: [0.3, 0.5, 1], label: (n) => `${Math.round(n * 100)}%` },
};

export function graphicsOf(saved) {
  return Object.fromEntries(Object.entries(GRAPHICS).flatMap(([key, { values }]) => values.includes(saved?.[key]) ? [[key, saved[key]]] : []));
}

/** What a measure is made of. */
export function gradeNamed(name, graphics) {
  const set = { name, ...(SETS[name] ?? SETS.high), ...graphics };
  if (graphics?.leaves !== undefined) set.leafSize = GRADES.map((k) => SETS[k]).find((g) => g.leaves === set.leaves).leafSize;
  if (graphics?.grass !== undefined) set.grassWide = GRADES.map((k) => SETS[k]).find((g) => g.grass === set.grass).grassWide;
  return set;
}

/**
 * The measure to begin with. `q`: the address's parameters, which win; `wanted`: what Settings says (auto, or a
 * measure); `found`: what the game came to for itself on an earlier visit. `auto`: whether the game is to go on
 * finding it for itself.
 */
export function qualityOf(q, wanted = 'auto', found = null, graphics) {
  const asked = GRADES.includes(q.get('q')) ? q.get('q') : null, preset = GRADES.includes(wanted);
  const name = asked ?? (preset ? wanted : GRADES.includes(found) ? found : 'high');
  const fixed = Boolean(asked) || q.has('qv');
  const set = { ...gradeNamed(name, !fixed && preset ? graphicsOf(graphics) : null), auto: !fixed && !preset, fixed };
  for (const pair of (q.get('qv') ?? '').split(',')) {
    const [k, v] = pair.split(':');
    if (Object.hasOwn(SETS.high, k) && v !== undefined && Number.isFinite(Number(v))) { set[k] = Number(v); set.name = `${name}*`; }
  }
  return set;
}
