// Magic: a meadow, seen through the eyes of whoever is walking in it, staff in hand.
//   ?capture       no clock: window.lab.step(dt, n) advances it (for stills and films)
//   ?patch-test=1  as Patch's test opens it: it begins by itself once loaded, never pauses, and reads no controller;
//                  the rival walks about and never attacks, so whoever is walked by the test's keys is never down
//   ?nostaff       the staff is not drawn
//   ?marks         a burnt patch and a frozen one by the start
//   ?noruin        no ruin (the thing there is to break), and so no physics
//   ?sandbox       no duel: the meadow as it was, with all eight spells and the buildings, and a wizard who rehearses
//   ?bot=0..1      how well the other wizard fights (0.2)
//   ?calm          the other wizard begins calm: he moves and never attacks
//   ?asleep        he begins still: he stands where he is and does nothing (T goes round: fights, calm, still)
//   ?nowizard      no wizards: neither the one by the start nor your own
//   ?still         the wizard by the start stands still (for stills of him)
//   ?first         begins seen through your own eyes, not from behind your wizard (V changes the view)
import * as THREE from 'three';
import { createAir, SUN } from './air.js';
import { createWorld } from './meadow/world.js';
import { createStaff } from './staff.js';
import { createPage } from './page.js';
import { GRADES, GRAPHICS, gradeNamed, graphicsOf, qualityOf } from './quality.js';
import { Walker } from './player.js';
import { Input } from './input.js';
import { createFx } from './fx.js';
import { createFire } from './fire.js';
import { createFlames } from './flames.js';
import { createBeam } from './beam.js';
import { createRuin } from './ruin.js';
import { createBlast } from './blast.js';
import { createHole } from './hole.js';
import { createGather } from './gather.js';
import { createZenith } from './zenith.js';
import { createTwister } from './twister.js';
import { createSpells, SPELLS } from './spells.js';
import { createSound } from './sound.js';
import { createTime } from './time.js';
import { spellBar } from './hud.js';
import { loadWizard, rehearse } from './wizard.js';
import { createDuel, RULES } from './duel.js';
import { duelRuleName } from './duel-hud.js';
import { createNet } from './net.js';
import { createMenu } from './menu.js';
import { createMusic, createHymn, createAnthem } from './music.js';
import { glyph, kindOf, padNow, KINDS } from './pads.js';
import { createCleave } from './cleave.js';
import { createGiant } from './giant.js';
import { createWardBrush } from './ward-brush.js';
import { createPurple } from './purple.js';
import { createShrine } from './shrine.js';

const q = new URLSearchParams(location.search);
const GRADE_NAMES = { auto: '自动', high: '高', medium: '中', low: '低' };
const gradeName = (name) => name.endsWith('*') ? `${GRADE_NAMES[name.slice(0, -1)]}（自定义）` : GRADE_NAMES[name];
// (how much of the meadow this machine is given: quality.js)
// (what Settings says of it, and what the game came to for itself last time, are read before anything is made)
const grade = (() => { let kept = {}, found = null; try { kept = JSON.parse(localStorage.getItem('small-magic.settings') ?? '{}') ?? {}; found = localStorage.getItem('small-magic.grade'); } catch { /* nothing kept */ } return qualityOf(q, kept.quality, found, kept.graphics); })();
const capture = q.has('capture'), testing = q.has('patch-test');
// ?dev: what is there for making the game, kept from players: the rule sets (a Rules page, the keys 5 to 0 and their name
// under the round), the rival calmed or stilled with T, and Settings' menu sounds and looking about.
const dev = q.has('dev');
if (dev) document.body.classList.add('dev');
// A duel, unless the sandbox is asked for: no buildings to break, and the duel's own spells in place of the sandbox's.
// (And unless there is no wizard to fight as: a copy of the repository has none, and is the sandbox. Said further down.)
let duelling = !q.has('sandbox') && !q.has('nowizard');
// What is missing from this copy, said where it is seen: one line at the foot of the page.
const lacking = [];
const lack = (text) => { lacking.push(text); const note = document.getElementById('note'); if (note) { note.textContent = lacking.join(' · '); note.hidden = false; } };
if (q.has('shot')) document.body.classList.add('shot');
const timings = {};
let mark = performance.now();
const lap = (name) => { const now = performance.now(); timings[name] = Math.round(now - mark); mark = now; };
const loading = document.getElementById('loading');
// The cover is over everything while the meadow is made, and until they begin.
const title = document.getElementById('title'), bar = document.getElementById('sigil');
if (capture) title?.remove();
let shown = true, loaded = false, told = 0.02, begun = capture, paused = false;
// (the title, where the game is a duel: the meadow is alive behind the menu, and seen from an eye that goes slowly by)
let titled = false, titleT = 0, leaveTitle = null, menuUp = false;
// (a menu over a game: what is typed and moved is the menu's, not the wizard's, whether or not the game has stopped)
let deaf = false;
const titleEye = { position: new THREE.Vector3(), target: new THREE.Vector3() };
const say = (text) => { told = Math.min(0.95, told + 0.1); if (loading) loading.textContent = text; bar?.style.setProperty('--p', told); };
const turn = () => new Promise((resolve) => setTimeout(resolve, 0));
// If making the game fails, they are told so, and are not left looking at a circle that will never close.
let ready = false;
const failed = (e) => { if (ready || !loading?.isConnected) return; loading.textContent = '启动失败，请刷新页面'; loading.classList.add('failed'); console.error('loading failed:', e?.reason ?? e?.error ?? e?.message ?? e); };
addEventListener('error', failed);
addEventListener('unhandledrejection', failed);

const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
const pixelRatio = () => capture ? 1 : Math.min(devicePixelRatio, grade.ratio) * grade.scale;
let fitW = innerWidth, fitH = innerHeight;
renderer.setDrawingBufferSize(fitW, fitH, pixelRatio());
renderer.autoClear = false;
// A browser with its hardware acceleration off draws on the processor: a frame takes seconds, and loading minutes.
// They are told what to change, at once, and nothing more is made. (?slow: go on all the same.)
{
  const gl = renderer.getContext(), named = gl.getExtension('WEBGL_debug_renderer_info');
  const card = named ? String(gl.getParameter(named.UNMASKED_RENDERER_WEBGL)) : '';
  if (!capture && !q.has('slow') && /swiftshader|llvmpipe|softpipe|software|basic render/i.test(card)) {
    if (loading) { loading.textContent = '请在浏览器设置中开启硬件加速'; loading.classList.add('failed'); }
    console.warn('drawn on the processor:', card);
    await new Promise(() => {});
  }
}
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
// 树叶的投影随风变化，不能仅凭角色和建筑静止来复用阴影图。
renderer.shadowMap.autoUpdate = grade.shadowEvery <= 1;
let shadowIn = 0;
document.getElementById('view').appendChild(renderer.domElement);
// Listened for from the start, not once loaded: the page may go fullscreen while the world is still being made.
const fitting = [];
let pausedRedraw = 0;
function redrawStill() {
  if (!ready || !paused || pausedRedraw) return;
  // 改画布尺寸会清空上一帧；暂停只补画，不推进游戏状态。
  pausedRedraw = requestAnimationFrame(() => {
    pausedRedraw = 0;
    if (paused && shown) drawFrame();
  });
}
function fitView() {
  const changed = fitW !== innerWidth || fitH !== innerHeight;
  fitW = innerWidth; fitH = innerHeight;
  const ratio = pixelRatio();
  if (changed || renderer.getPixelRatio() !== ratio) renderer.setDrawingBufferSize(fitW, fitH, ratio);
  for (const fit of fitting) fit();
  redrawStill();
}
addEventListener('resize', fitView);
function watchDpr() {
  matchMedia(`(resolution: ${devicePixelRatio}dppx)`).addEventListener('change', () => {
    watchDpr();
    fitView();
  }, { once: true });
}
watchDpr();

const scene = new THREE.Scene();
lap('start');
const air = createAir();
const wizardWorld = { get atlas() { return world.atlas; }, ground: (x, z) => world.ground(x, z), sunAt: (...args) => world.sunAt(...args) };
const wizards = q.has('nowizard') ? null : await loadWizard({ air, world: wizardWorld, scene }).catch((e) => { console.warn('no wizard:', e?.message ?? e); return null; });
if (duelling && !wizards) duelling = false;
const world = await createWorld({ air, renderer, scene, say, turn, grade, sandbox: !duelling });
const camera = new THREE.PerspectiveCamera(world.fov, innerWidth / innerHeight, 0.12, grade.distance);
fitting.push(() => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });
// ?marks: a burnt patch and a frozen one by the start, to see that the ground takes what magic will write to it
if (q.has('marks')) { world.mark(-5, 27, 4.5, 0, 1); world.mark(5.5, 26, 4.5, 1, 1); }
lap('world');

say('正在准备法杖');
await turn();
const walker = new Walker(world);
const staff = q.has('nostaff') ? null : createStaff({ air, atlas: world.atlas });
if (staff) { staff.resize(innerWidth / innerHeight); fitting.push(() => staff.resize(innerWidth / innerHeight)); }
// Wizards: the figure every player is seen as. One is your own, seen only when the view is from behind him (V);
// the other stands for another player, and for now goes through what a player does by himself, a few paces along the way.
const other = wizards?.make() ?? null, me = wizards?.make() ?? null;
if (other) { const s = world.start; other.place(s.x + Math.sin(s.yaw) * 7, s.z + Math.cos(s.yaw) * 7, s.yaw + Math.PI); }
const drill = other && !q.has('still') && !duelling ? rehearse(other, world) : null;
if (me) me.body.visible = false;
let third = !q.has('first');
const followOffset = new THREE.Vector3();
// (what the spell in hand is doing, as the staff is told it: your own wizard is told the same)
const spellNow = { colour: '#58d8ff', power: 1, circle: 0, kick: 0 };
if (staff) {
  const cast0 = staff.cast, tip0 = staff.tip;
  staff.cast = (colour, power, circle, kick, dt, sides) => { spellNow.colour = colour; spellNow.power = power; spellNow.circle = circle; spellNow.kick = kick; cast0(colour, power, circle, kick, dt, sides); };
  // (seen from behind, a spell leaves the staff he holds, not the one before the eye)
  // 没有模型时保留屏幕上的法杖，但施法起点不随镜头后移。
  staff.tip = (eye, out) => third && me ? me.held.heart(out) : tip0(eye, out).sub(followOffset);
}
const input = new Input(renderer.domElement, { pads: !capture && !testing && !q.has('nopad') });
const post = createPage(renderer, grade.samples);
/** The measure of quality is changed, now: by Settings, or by the game finding its frames long. */
function regrade(name, graphics) {
  const next = gradeNamed(name, graphics);
  if (Object.keys(next).every((key) => next[key] === grade[key])) return;
  Object.assign(grade, next);
  camera.far = grade.distance; post.samples = grade.samples; world.less(grade);
  renderer.shadowMap.autoUpdate = grade.shadowEvery <= 1; shadowIn = 0; renderer.shadowMap.needsUpdate = true;
  fitView();
}
world.less(grade);
// 用显卡计时器而不是等待回调的时间，避免刷新率和系统负载影响选档。
const MOST = { high: 11.5, medium: 15 };
async function costNow(gl, timer) {
  const queries = [];
  world.prepareRender();
  let least = Infinity;
  try {
    for (let i = 0; i < 4; i++) {
      if (document.hidden || gl.isContextLost()) return Infinity;
      const query = gl.createQuery();
      if (!query) return Infinity;
      queries.push(query);
      renderer.shadowMap.needsUpdate = true;
      gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
      post.render(scene, camera, null, SUN);
      gl.endQuery(timer.TIME_ELAPSED_EXT);
      if (!await gpuDone()) return Infinity;
    }
    if (gl.getParameter(timer.GPU_DISJOINT_EXT)) return Infinity;
    for (let i = 1; i < queries.length; i++) {
      const query = queries[i];
      if (gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) least = Math.min(least, gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6);
    }
  } finally {
    for (const query of queries) gl.deleteQuery(query);
  }
  return least;
}
async function findGrade() {
  if (!grade.auto || capture || testing || document.visibilityState !== 'visible') return;
  const key = 'EXT_disjoint_timer_query_webgl2';
  if (!renderer.extensions.has(key)) return;
  const gl = renderer.getContext(), timer = renderer.extensions.get(key);
  if (gl.getParameter(timer.GPU_DISJOINT_EXT)) return;
  // (always from the most: what was kept from an earlier visit is only what is drawn until this has been done)
  const previous = grade.name;
  regrade(GRADES[0]);
  let c = await costNow(gl, timer), i = 0;
  while (Number.isFinite(c) && i < GRADES.length - 1 && c > MOST[GRADES[i]]) {
    i = c > MOST[GRADES[i]] * 2.6 ? GRADES.length - 1 : i + 1;
    regrade(GRADES[i]);
    if (i < GRADES.length - 1) c = await costNow(gl, timer);
  }
  if (!Number.isFinite(c)) { regrade(previous); return; }
  try { localStorage.setItem('small-magic.grade', grade.name); } catch { /* nowhere to keep it */ }
}
// What it chose is said once, small, under the spells, for four seconds as play first begins: only where it chose less
// than all of it, and only with Settings at `auto` (who chose for themselves knows).
const gradeNote = { el: document.getElementById('grade-note'), at: 0, done: false };
function sayGrade(now) {
  if (gradeNote.done || !gradeNote.el) return;
  if (!gradeNote.at) {
    if (!begun || capture || testing) return;
    if (!grade.auto || grade.name === GRADES[0]) { gradeNote.done = true; return; }
    gradeNote.at = now; gradeNote.el.textContent = `画质：${gradeName(grade.name)} · 可在设置中调整`; gradeNote.el.hidden = false;
    requestAnimationFrame(() => gradeNote.el.classList.add('on'));
  } else if (now - gradeNote.at > 5200) { gradeNote.el.hidden = true; gradeNote.done = true; }
  else if (now - gradeNote.at > 4000) gradeNote.el.classList.remove('on');
}
// The frame rate, where Settings has it shown: how many frames there were in the last half second, said twice a second.
const fps = { el: document.getElementById('fps'), on: false, n: 0, from: 0 };
function countFrame(now) {
  if (!fps.on || !fps.el) return;
  if (!fps.from) { fps.from = now; fps.n = 0; return; }
  fps.n++;
  if (now - fps.from >= 500) { fps.el.textContent = `${Math.round((fps.n * 1000) / (now - fps.from))} 帧/秒`; fps.from = now; fps.n = 0; }
}
function showFps(on) { fps.on = Boolean(on) && !capture; fps.from = 0; if (fps.el) { fps.el.hidden = !fps.on; if (!fps.on) fps.el.textContent = ''; } }
// And as a second look, in case that could not be done (the window was not being looked at as it loaded) or was wrong: in the first seconds of play, each time the middle frame of fifty is long (under about
// forty a second) twice running, the measure goes down one; what it comes to is kept for the next visit. Only while
// the window is being looked at: a window behind another is slowed by the browser, and that is not the machine.
const auto = { frames: [], slow: 0, left: 0 };
function autoGrade(ms) {
  if (!grade.auto || auto.left <= 0 || document.visibilityState !== 'visible' || !document.hasFocus()) return;
  auto.left--; auto.frames.push(ms);
  if (auto.frames.length < 50) return;
  const mid = auto.frames.sort((a, b) => a - b)[25]; auto.frames.length = 0;
  if (mid <= 24) { auto.slow = 0; return; }
  if (++auto.slow < 2) return;
  auto.slow = 0;
  const i = GRADES.indexOf(grade.name);
  if (i < 0 || i >= GRADES.length - 1) { auto.left = 0; return; }
  regrade(GRADES[i + 1]); auto.left = Math.max(auto.left, 400);
  try { localStorage.setItem('small-magic.grade', grade.name); } catch { /* nowhere to keep it */ }
}

// magic: what is seen of it in the air, the fire that spreads by itself, and the spells
const fx = createFx(air);
scene.add(fx.group);
// things to break: what is built in the meadow, standing on Patch's destruction physics. Where there is no WebGPU, none.
// (They are raised before the fire is made: nothing grows through their paving, so nothing burns there.)
say('正在搭建房屋');
await turn();
const ruin = q.has('noruin') || duelling ? null : await createRuin({ air, meadow: world, scene, fx, say: () => say('正在砌筑墙体'), turn, slowCard: Number(q.get('slowcard')) || 1, share0: grade.name === 'low' ? 0.6 : grade.name === 'medium' ? 1 : 2, rung0: grade.name === 'low' ? 1 : 0 }).catch((e) => { console.warn('no buildings:', e); return null; });
if (ruin) world.blockers = (f) => { ruin.block(f); world.capBlock?.(f); };
// (no WebGPU, or it failed: the meadow and the spells are all there, the buildings are not, and they are told why)
else if (!q.has('noruin') && !duelling) lack('浏览器缺少 WebGPU 支持，建筑物无法加载');
lap('ruin');
const flames = createFlames(air);
scene.add(flames.mesh);
const fire = createFire({ world, air, fx, flames });
const spellsBar = spellBar(document.getElementById('spells'), SPELLS);
const beam = createBeam(air);
scene.add(beam.mesh);
// (the ground is dug where there are no duels: in one, both would have to see the same holes)
world.digs = !duelling && !q.has('nodig');
const blast = createBlast({ air, world, fx, fire, ruin, scene, frozen: () => time.pace === 0 });
const hole = createHole({ air, world, fx, fire, ruin, scene });
const twister = createTwister({ air, world, fx, fire, ruin, scene });
// (Gather is the sandbox's: what it does to the ground and the buildings is not something two could share in a duel)
const gather = !duelling ? createGather({ air, world, fx, ruin, scene, fire, quality: q.has('gq') ? Number(q.get('gq')) : null, heard: (what, o) => sound?.cue(what, o) }) : null;
// (and its music: fetched when the spell is first taken up, not before)
const zenith = !duelling ? createZenith({ air, world, fx, ruin, scene, fire, heard: (what, o) => sound?.cue(what, o) }) : null;
// (Zenith's music)
const anthem = zenith && !testing && !q.has('nosound') && !q.has('nomusic') ? createAnthem({ ctx: () => sound?.ctx }) : null;
const hymn = gather && !testing && !q.has('nosound') && !q.has('nomusic') ? createHymn({ ctx: () => sound?.ctx }) : null;
const heardArcane = (what, o) => sound?.cue(what, o);
const ward = !duelling ? createWardBrush({ air, world, scene, fx, heard: heardArcane }) : null;
if (ruin) ruin.ward = ward;
const giant = !duelling ? createGiant({ air, world, ruin, fx, scene, walker, ward, heard: heardArcane }) : null;
const purple = !duelling ? createPurple({ air, world, ruin, fx, scene, giant, ward, heard: heardArcane }) : null;
const shrine = !duelling ? createShrine({ air, world, ruin, fx, scene, giant, ward, heard: heardArcane }) : null;
const time = createTime({ air, world, fx, fire, ruin, blast, hole, twister, scene, actors: [ward, giant, purple, shrine].filter(Boolean) });
fitting.push(() => time.resize(innerHeight * renderer.getPixelRatio()));
// (the Cleave draws its stroke in the scene and runs its own instant; its sounds go to the sound, which is made further down)
const cutTip = document.getElementById('cut-tip');
const cleave = staff && !duelling ? createCleave({ air, world, ruin, fx, scene, camera, giant, heard: heardArcane }) : null;
const spells = staff && !duelling ? createSpells({ world, air, fx, fire, staff, beam, ruin, blast, hole, twister, time, cleave, giant, gather, zenith, ward, purple, shrine, camera, walker, dom: renderer.domElement, canCast: () => begun && !paused && !deaf, onSelect: (i) => { spellsBar.select(i); if (SPELLS[i]?.key === 'gather') hymn?.ready(); if (SPELLS[i]?.key === 'zenith') anthem?.ready(); } }) : null;
spellsBar.select(spells?.selected ?? 0);
fitting.push(() => post.resize());
lap('staff');

// Sound. A film of the game is made with no clock and no sound card: then the sound is worked out alongside, frame by
// frame, only when it is asked for (?capture&sound=<seconds>).
// (If a browser will not make it, the game is played without: it is never a reason not to load.)
let onQuiet = null;
const sound = q.has('nosound') || (capture && !q.get('sound')) ? null : (() => { try { return createSound({ offline: capture ? Number(q.get('sound')) : 0 }); } catch (e) { console.warn('no sound:', e); return null; } })();
if (sound && !capture) {
  for (const what of ['pointerdown', 'keydown']) addEventListener(what, () => sound.wake());
  addEventListener('keydown', (e) => { if (e.code === 'KeyM') { sound.quiet = !sound.quiet; onQuiet?.(sound.quiet); } });
}

if (sound && spells) spells.hear = (what, o) => sound.cue(what, o);

// The duel: you and the other wizard, by the same rules.
const duel = duelling && me && other ? createDuel({ world, air, fx, scene, camera, walker, staff, me, other, sound, dom: capture ? null : renderer.domElement, view: () => third, skill: q.has('bot') ? Math.min(1, Math.max(0, Number(q.get('bot')))) : 0.2, calm: q.has('calm') || testing, asleep: q.has('asleep'), dev, set: q.get('rules') ?? 'duel' }) : null;
// Another player to fight, where the game is played on Patch (net.js); what the page does about it is said further down.
let onNet = null;
const net = duel ? createNet({ duel, onChange: (s) => onNet?.(s) }) : null;
if (duel) { document.getElementById('spells').hidden = true; const h = document.getElementById('hint'); if (h) h.innerHTML = `WASD 移动 &middot; Space 跳跃，空中可再跳 &middot; Shift 冲刺，配合 Space 向上冲刺<br>左键点按施放闪电，长按蓄力火球 &middot; 右键护盾 &middot; F 石墙 &middot; Q 或滚轮键引爆 &middot; 长按 E 施放冰霜${dev ? ' &middot; T 让对手停止攻击或静止' : ''} &middot; V 切换视角 &middot; P 暂停 &middot; H 隐藏提示${dev ? '<br>5 6 7 8 9 0 切换规则' : ''}`; }

// The one clock. Everything that moves is a function of it; `pace` is how fast it runs (1 as a rule).
const clock = { pace: 1 };
let padCast = false;
let free = null;
let shaking = 0;
const blastAt = new THREE.Vector3(), behind = new THREE.Vector3(), anchor = new THREE.Vector3(), eyeAt = { position: new THREE.Vector3() };
// The sandbox put back as it was: the buildings raised again, every tree standing, the ground unburnt and unfrozen,
// the earth untorn, no fire anywhere, nothing in the air. Whoever plays stays where they stand. (R, or the top button held.)
const state0 = world.state.data.slice(), woods0 = world.trees.map((t) => (t ? [t.burnt ?? 0, t.frost ?? 0] : null));
const resetTip = document.getElementById('reset-tip');
if (resetTip) resetTip.hidden = Boolean(duel) || !spells || capture;
const wideQ = new THREE.Quaternion(), wideM = new THREE.Matrix4();
function resetMeadow() {
  if (!spells || duel) return;
  if (resetTip) { resetTip.classList.add('done'); setTimeout(() => resetTip.classList.remove('done'), 450); }
  time.forget();
  spells.reset();
  giant?.clear();
  // (the ground first, filled where it was dug: then what stands on it is put back)
  world.unbare(0);
  world.unboil?.();
  ruin?.reset();
  fire.reset();
  world.state.data.set(state0); world.state.touch();
  world.trees.forEach((t, i) => { if (!t || !woods0[i]) return; t.burnt = woods0[i][0]; t.frost = woods0[i][1]; t.burning = 0; t.warm = 0; t.shake = 0; world.treeChanged(t); });
}
// The sandbox has the duel's dash: the same bound on a gust, as far and as fast (duel.js, RULES.dash), upward with a
// jump held, and one to spend at a time. Shift, or the right one of a pad's four. It has no medallion: it is not a spell.
const hop = { t: 0, way: [0, 0], up: 0, far: 0, wait: 0, since: 9 }, HOP_COLOUR = [0.75, 0.95, 1];
function gustOn(dt, inp) {
  const D = RULES.dash;
  hop.wait = Math.max(0, hop.wait - dt);
  if (inp.dash && hop.t <= 0 && hop.wait <= 0 && !paused) {
    const sy = Math.sin(walker.yaw), cy = Math.cos(walker.yaw), x = inp.move.y * sy - inp.move.x * cy, z = inp.move.y * cy + inp.move.x * sy, l = Math.hypot(x, z);
    if (inp.jumpHeld) { hop.up = l > 0.1 ? 0.87 : 1; hop.way = l > 0.1 ? [(x / l) * 0.5, (z / l) * 0.5] : [0, 0]; hop.far = D.up; }
    else { hop.up = 0; hop.way = l > 0.1 ? [x / l, z / l] : [sy, cy]; hop.far = D.far; }
    hop.t = D.takes; hop.wait = D.every;
    // (where he left: a ring of runes, and the grass's leaves thrown up)
    const f = walker.feet;
    for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; fx.spawn({ kind: 7, x: f.x + Math.cos(a) * 0.7, y: f.y + 0.25, z: f.z + Math.sin(a) * 0.7, vx: Math.cos(a) * 1.5, vy: 0.8, vz: Math.sin(a) * 1.5, life: 0.5, size: [0.2, 0.3], colour: HOP_COLOUR }); }
    for (let i = 0; i < 14; i++) fx.spawn({ kind: 4, x: f.x + fx.rnd(0.5), y: f.y + 0.2, z: f.z + fx.rnd(0.5), vx: -hop.way[0] * 3 + fx.rnd(2), vy: 2 + 2 * Math.random(), vz: -hop.way[1] * 3 + fx.rnd(2), life: 0.9 + 0.6 * Math.random(), size: [0.07, 0.07], colour: [0.36, 0.7, 0.24], grav: -6, drag: 1, spin: fx.rnd(8) });
    sound?.cue('windThrow', { charge: 0 });
  }
  if (hop.t > 0) {
    // (fastest as it takes him, easing as it sets him down; he does not fall while it has him)
    const sp = (hop.far / D.takes) * 3 * (hop.t / D.takes) ** 2, f = walker.feet;
    walker.shove(hop.way[0] * sp * dt, hop.way[1] * sp * dt);
    f.y += hop.up * sp * dt; walker.vel.y = 0; walker.hang = true;
    if (hop.up > 0) walker.grounded = false;
    // (the gust he rides is seen: a ribbon of light and moving air where he has just been)
    for (let q = Math.max(2, sp * dt * 7); q > 0; q--) {
      const back = Math.random() * sp * dt, x = f.x - hop.way[0] * back, z = f.z - hop.way[1] * back, y = f.y + 0.25 + 1.5 * Math.random();
      fx.spawn({ kind: 3, x: x + fx.rnd(0.25), y, z: z + fx.rnd(0.25), vx: hop.way[0] * 2 + fx.rnd(0.6), vy: fx.rnd(0.6), vz: hop.way[1] * 2 + fx.rnd(0.6), life: 0.45 + 0.4 * Math.random(), size: [0.14, 0.03], colour: HOP_COLOUR });
      if (q % 2 < 1) fx.spawn({ kind: 5, x, y, z, vx: hop.way[0] * 20, vy: 0, vz: hop.way[1] * 20, life: 0.22 + 0.15 * Math.random(), size: [0.016, 0.016], colour: [0.92, 1, 0.96], alpha: 0.6, rot: 30 + 30 * Math.random() });
    }
    fx.spawn({ kind: 6, x: f.x, y: f.y + 1.0, z: f.z, life: 0.32, size: [1.5, 0.5], colour: HOP_COLOUR, alpha: 0.22 });
  }
  const rode = hop.t; hop.t = Math.max(0, hop.t - dt);
  // (as it sets him down he keeps some of its speed: a jump made then goes far)
  if (rode > 0 && hop.t <= 0) { walker.vel.x += hop.way[0] * D.carry; walker.vel.z += hop.way[1] * D.carry; if (hop.up > 0) walker.vel.y = 2; walker.hang = false; }
  hop.since = hop.t > 0 ? 0 : hop.since + dt;
}
function tick(dt) {
  dt = Math.min(dt, 1 / 20);
  // (a blast all but stops time for the instant it lands)
  // (and the spell of time stops it, and winds it back)
  // (and the Cleave stops it for its instant)
  const worldPace = clock.pace * blast.pace * hole.pace * time.pace * (cleave?.pace ?? 1) * (gather?.pace ?? 1) * (zenith?.pace ?? 1);
  const wardPace = ward?.pace ?? 1, purplePace = purple?.pace ?? 1, shrinePace = shrine?.pace ?? 1;
  const pace = worldPace * Math.min(wardPace, giant?.pace ?? 1, purplePace, shrinePace), back = time.back;
  // (a singularity opens the eye wider)
  const fovNow = world.fov + hole.fov + (gather?.fov ?? 0) + (zenith?.fov ?? 0) + (duel?.fov ?? 0) + (cleave?.fov ?? 0) + (giant?.fov ?? 0)
    + (ward?.fov ?? 0) + (purple?.fov ?? 0) + (shrine?.fov ?? 0) + (duel ? 0 : 9 * Math.sin(Math.PI * Math.min(1, hop.t / RULES.dash.takes)));
  if (Math.abs(camera.fov - fovNow) > 0.01) { camera.fov = fovNow; camera.updateProjectionMatrix(); }
  air.uniforms.uNow.value += dt * pace - dt * back;
  const inp = input.read(dt);
  if (deaf) { inp.move.x = inp.move.y = 0; inp.look.x = inp.look.y = 0; inp.jump = inp.jumpHeld = false; inp.sprint = false; inp.cast = null; inp.spell = 0; inp.zoom = 0; inp.duel = null; inp.view = false; }
  if (inp.view) third = !third;
  duel?.shape(inp);
  if (spells) {
    if (inp.spell) spells.select(spells.selected + inp.spell);
    if ((inp.cast === true) !== padCast) { padCast = inp.cast === true; spells.pad(inp.cast ?? null); }
  }
  if (inp.any) sound?.wake();
  if (inp.reset && !deaf) resetMeadow();
  if (resetTip && !resetTip.hidden) resetTip.style.setProperty('--g', inp.resetHold ?? 0);
  // (while the Cleave is drawn the look moves its brush, and the view holds still)
  // (and while its brush is out he stands where he is; the right button, or a pad's left trigger, puts it away)
  if (inp.strafe) { if (cleave?.locked) cleave.cancel(); if (ward?.locked) spells?.cancelArcane(); }
  if (cleave?.steer(inp.look.x, inp.look.y) || ward?.steer(inp.look.x, inp.look.y)) { inp.look.x = 0; inp.look.y = 0; inp.move.x = 0; inp.move.y = 0; inp.jump = inp.jumpHeld = false; inp.sprint = false; inp.dash = false; inp.spell = 0; }
  if (cutTip) cutTip.hidden = cleave?.phase !== 'aim';
  // (and while Zenith holds them in the sky they hang where they are, and look about)
  if (zenith?.locked) { inp.move.x = 0; inp.move.y = 0; inp.jump = inp.jumpHeld = false; inp.sprint = false; inp.dash = false; inp.spell = 0; }
  // (the Cleave's stopped and slowed time is his as well: he walks, jumps and falls as slowly as the world goes, and
  // only his look is his own. Otherwise he ran about at full speed among things hanging in the air.)
  walker.update(dt * (cleave?.pace ?? 1), inp);
  if (spells && !duel) gustOn(dt * (cleave?.pace ?? 1), inp);
  // (the title's eye: behind your own wizard and to his left, a little above his shoulder, swaying slowly. It looks
  // along the way he faces and a little to the left of it, so that he stands large in the right of the view with
  // his rival beyond him, and the menu has the left.)
  if (titled && duel) {
    titleT += dt;
    const a = duel.you.feet, b = duel.foe.feet, far = Math.hypot(b.x - a.x, b.z - a.z) || 1, dx = (b.x - a.x) / far, dz = (b.z - a.z) / far, lx = dz, lz = -dx;
    const back = 4.3 + 0.35 * Math.sin(titleT * 0.05), side = 2.5 + 0.45 * Math.sin(titleT * 0.071 + 1), ex = a.x - dx * back + lx * side, ez = a.z - dz * back + lz * side;
    titleEye.position.set(ex, Math.max(world.ground(ex, ez) + 0.9, a.y + 1.75 + 0.12 * Math.sin(titleT * 0.09)), ez);
    titleEye.target.set(a.x + dx * 10 + lx * 4.2, a.y + 1.45, a.z + dz * 10 + lz * 4.2);
  }
  if (free) { camera.position.copy(free.position); camera.lookAt(free.target); } else walker.look(camera);
  eyeAt.position.copy(walker.feet).setY(walker.feet.y + 1.66);
  // (from behind your own wizard: back along the way you look, a little over his right shoulder, never under the ground)
  followOffset.set(0, 0, 0);
  if (third && !free) {
    if (!me) followOffset.copy(camera.position);
    // (in a dash the eye is left behind a moment and comes after, so that he is seen to go)
    const keep = duel?.follow ?? (hop.since > 0.7 ? 0 : 6 + 39 * (hop.since / 0.7));
    if (keep > 0) camera.position.copy(anchor.lerp(camera.position, 1 - Math.exp(-dt * keep))); else anchor.copy(camera.position);
    camera.updateMatrixWorld(true);
    camera.position.addScaledVector(behind.setFromMatrixColumn(camera.matrixWorld, 2), 3.3).addScaledVector(behind.setFromMatrixColumn(camera.matrixWorld, 0), 0.62);
    camera.position.y = Math.max(camera.position.y + 0.22, world.ground(camera.position.x, camera.position.z) + 0.35);
    if (!me) followOffset.sub(camera.position).negate();
  } else if (!free) anchor.copy(camera.position);
  // (and Zenith: back behind whoever hangs in the sky under their sun)
  const farView = zenith && zenith.view.k > 0 ? zenith.view : null, wide = !free && farView ? farView.k : 0;
  if (wide > 0) { camera.updateMatrixWorld(true); wideQ.setFromRotationMatrix(wideM.lookAt(farView.eye, farView.target, camera.up)); camera.position.lerp(farView.eye, wide); camera.quaternion.slerp(wideQ, wide); followOffset.multiplyScalar(1 - wide); }
  camera.updateMatrixWorld(true);
  world.update(dt, walker.feet, camera, walker.speed);
  staff?.update(dt, walker, camera, world.sunAt?.(camera.position) ?? 1);
  if (me && !duel) {
    me.body.visible = third || wide > 0.03;
    if (me.body.visible) {
      // (a spell that is poured is neither gathered nor thrown: his arms are not raised for it)
      const pours = Boolean(SPELLS[spells?.selected ?? 0]?.pour);
      me.drive({ x: walker.feet.x, y: walker.feet.y, z: walker.feet.z, yaw: walker.yaw, vx: walker.vel.x, vz: walker.vel.z, grounded: walker.grounded, circle: pours ? 0 : spellNow.circle, kick: pours ? 0 : spellNow.kick, pour: Boolean(spells?.cast.pour), colour: spellNow.colour, power: spellNow.power });
      me.update(dt * pace, camera);
    }
  }
  drill?.update(dt * pace, eyeAt);
  if (!duel) other?.update(dt * pace, camera);
  time.before(dt);
  ruin?.update(dt * pace);
  // (what the Cleave cut off the land: hung by the clock on the wall, slid by the world's)
  world.slide?.(dt * pace, dt, fx, ruin?.heave);
  if (spells) spells.update(dt * pace, dt); else { blast.update(dt * pace, dt, camera.position); hole.update(dt * pace, dt, camera.position); twister.update(dt * pace, dt, camera.position); }
  if (time.pace > 0) giant?.update(dt * worldPace * Math.min(wardPace, purplePace, shrinePace), dt, (begun || capture) && !paused && !deaf);
  // 用施法后的状态决定是否绘制震动，按下时停的这一帧也不推进摆动相位。
  const timeStopped = time.pace === 0;
  if (!timeStopped) {
    const s = blast.shake + hole.shake + (gather?.shake ?? 0) + (zenith?.shake ?? 0) + twister.shake * 0.5 + (duel?.shake ?? 0) + (cleave?.shake ?? 0) * 0.8 + (giant?.shake ?? 0) * 0.6 + (ward?.shake ?? 0) + (purple?.shake ?? 0) + (shrine?.shake ?? 0);
    if (s > 0.002) {
      shaking += dt;
      camera.rotateX(Math.sin(shaking * 61) * Math.sin(shaking * 37 + 1) * 0.03 * s);
      camera.rotateY(Math.sin(shaking * 53 + 2) * Math.sin(shaking * 29) * 0.03 * s);
      camera.rotateZ(Math.sin(shaking * 47 + 4) * 0.018 * s);
    }
    if (cleave && (cleave.jolt.x || cleave.jolt.y || cleave.jolt.z)) { camera.rotateX(cleave.jolt.x); camera.rotateY(cleave.jolt.y); camera.rotateZ(cleave.jolt.z); }
    camera.updateMatrixWorld(true);
  }
  fire.step(dt * pace, camera.position);
  // (what the Cleave's blast throws is not slowed by the Cleave's own slowing of the world: by everything else, it is)
  { const cp = cleave?.pace ?? 1; fx.update(dt * pace - time.went, cp > 0.02 ? (dt * pace) / cp - time.went : dt * pace - time.went); }
  time.after(dt * pace);
  duel?.update(dt * pace);
  sound?.update(dt, { blast, hole, twister, time, ruin, camera, fire, cast: duel ? duel.cast : spells?.cast, theirs: duel?.theirs, world, walker, gather, zenith });
  hymn?.drive(gather, sound ? sound.quiet : true, dt);
  anthem?.drive(zenith, sound ? sound.quiet : true, dt);
  // (the rim of the spell in hand fills as it is gathered, and stands full while it is poured or held open)
  if (spells) { const c = spells.cast; spellsBar.charge(time.phase !== 'idle' ? time.left : c.holding ? c.charge : blast.charge > 0 ? blast.charge : cleave?.charge > 0 ? cleave.charge : zenith?.heat > 0 ? zenith.heat : gather?.heat > 0 ? gather.heat : c.pour || hole.phase === 'open' || twister.phase === 'gather' || twister.phase === 'live' ? 1 : 0); }
  // (the day goes dark red for a blast being gathered, and violet for a singularity)
  // (and the grey of a storm for a whirlwind)
  post.doomWarm = 0;
  if (twister.dark > hole.dark && twister.dark > blast.dark) { post.doom = twister.dark; post.doomTint(0.2 + 0.3 * twister.fire, 0.25 - 0.08 * twister.fire, 0.34 - 0.24 * twister.fire, 0.3); }
  else if (hole.dark > blast.dark) { post.doom = hole.dark; const g = hole.gone; post.doomTint(0.07 * (1 - g), 0.035 * (1 - g), 0.3 * (1 - 0.9 * g), 0.22 * (1 - g)); } else { post.doom = blast.dark; post.doomTint(0.5, 0.06, 0.05); }
  // (and a deep gold for Gather, while something stands before the sun)
  if (gather && gather.dark > Math.max(twister.dark, hole.dark, blast.dark)) { post.doomWarm = 1; post.doom = gather.dark; post.doomTint(0.3, 0.23, 0.13, 0.55); }
  const oldDoom = Math.max(twister.dark, hole.dark, blast.dark, gather?.dark ?? 0);
  if ((purple?.dark ?? 0) > oldDoom) { post.doomWarm = 0; post.doom = purple.dark; post.doomTint(0.15, 0.055, 0.32, 0.18); }
  if ((shrine?.dark ?? 0) > Math.max(oldDoom, purple?.dark ?? 0)) { post.doomWarm = 0; post.doom = shrine.dark; post.doomTint(0.39, 0.024, 0.045, 0.43); }
  post.sunDim = 1 - 0.8 * (gather?.cover ?? 0);
  post.time(time.on, time.gold, time.stopAge, time.releaseAge);
  post.ink = !timeStopped && blast.ink !== 0 ? blast.ink : gather?.ink ?? 0; post.rewind = time.streak; post.white = Math.max(timeStopped ? 0 : blast.white, hole.white, twister.white, gather?.white ?? 0, zenith?.white ?? 0, duel?.white ?? 0, purple?.white ?? 0, shrine?.white ?? 0); post.blaze = Math.max(blast.blaze * (1 - 0.88 * time.on), gather?.blaze ?? 0, zenith?.blaze ?? 0);
  if (zenith?.shockP > 0) post.shock(camera, zenith.shockAt, zenith.shockR, zenith.shockP);
  else if (gather?.shockP > 0) post.shock(camera, gather.shockAt, gather.shockR, gather.shockP);
  else if (hole.shockP > 0) post.shock(camera, hole.centre, hole.shockR, hole.shockP); else post.shock(camera, blastAt.copy(blast.centre).setY(blast.centre.y + 3), blast.shockR, blast.shockP);
  if (purple?.lens > 0 && hole.phase === 'idle') post.hole(camera, purple.centre, purple.radius, purple.lens, 0.4, 0, purple.radius * 3);
  else if (gather && gather.lens > 0 && hole.phase === 'idle') post.hole(camera, gather.centre, gather.radius * 0.75, gather.lens, gather.lensPull, 0, gather.radius * 3); else post.hole(camera, hole.centre, hole.radius, hole.power, hole.blur, hole.reach * 1.05);
  { const cp = gather?.post.on ? gather.post : cleave?.post; if (cp) post.cleave(cp); }
  post.dust(camera, zenith?.dust.on ? zenith.dust : gather?.dust);
  post.nova(zenith?.nova);
  post.sear(camera, zenith?.sear, air.uniforms.uNow.value);
  // (in stopped time the eye has all the time it wants to get used to a glare: the blaze over the whole view and the closing of the eye for fire ease off)
  post.heat = Math.min(1, fire.glare * 0.85 + (spells?.glare ?? 0) * 0.6) * (1 - 0.6 * time.on);
  if (grade.shadowEvery > 1 && --shadowIn <= 0) { shadowIn = grade.shadowEvery; renderer.shadowMap.needsUpdate = true; }
  drawFrame();
}

function drawFrame() {
  world.prepareRender();
  post.render(scene, camera, free || (third && me) || (zenith?.view.k ?? 0) > 0.03 ? null : staff, SUN);
}

// (the measuring tools were written for a figure seen from behind: these are the same handles on one seen from within)
const head = new THREE.Vector3();
const lab = window.lab = {
  grade, regrade, giant, gather, zenith, ward, purple, shrine, hymn, anthem, THREE, camera, input, post, renderer, scene, timings, world, walker, clock, air, fx, fire, flames, spells, ruin, blast, hole, twister, time, wizard: other, me, drill, duel, net, set third(v) { third = Boolean(v); }, get third() { return third; }, way: world.way, heightAt: world.ground, ground: world.ground, counts: world.counts,
  player: walker,
  follow: { get yaw() { return walker.yaw; }, set yaw(v) { walker.yaw = v; }, get pitch() { return walker.pitch; }, set pitch(v) { walker.pitch = v; }, want: 0, distance: 0, pivot: new THREE.Vector3() },
  doll: { man: { bones: { Head: { getWorldPosition: (v) => v.copy(walker.feet).setY(walker.feet.y + 1.66) } } } },
  step(dt = 1 / 60, n = 1) { for (let i = 0; i < n; i++) tick(dt); },
  sound,
  /** One frame, and the sound of it worked out before the next (films with sound). */
  async stepSound(dt = 1 / 60) { tick(dt); await sound.advance(dt); },
  setInput(fn) { input.override = fn; },
  /** Puts them at (x, z), facing (fx, fz). */
  teleport(x, z, fx, fz) { walker.place(x, z, Math.atan2(fx - x, fz - z)); tick(1 / 60); },
  /** A fixed view for stills: eye and what it looks at. Call with nothing to see through their eyes again. */
  view(eye, target) { free = eye ? { position: new THREE.Vector3(...eye), target: new THREE.Vector3(...target) } : null; },
};
void head;

say('正在点亮草原');
await turn();
if (!capture) await post.compile(scene, camera, staff);
lap('shaders');
// The first frames are drawn before Patch is told the demo is ready, and each is waited for: the card builds a
// good deal the first time it draws a thing, after JavaScript has gone on, and that must not land after ready.
function gpuDone() {
  const gl = renderer.getContext(), sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  if (!sync) return Promise.resolve(false);
  const deadline = performance.now() + 1000;
  gl.flush();
  return new Promise((resolve) => {
    const poll = () => {
      const status = gl.clientWaitSync(sync, 0, 0);
      if (status === gl.TIMEOUT_EXPIRED && performance.now() < deadline) return void setTimeout(poll, 2);
      gl.deleteSync(sync);
      resolve(status === gl.ALREADY_SIGNALED || status === gl.CONDITION_SATISFIED);
    };
    poll();
  });
}
// Everything magic draws is drawn in these frames too, small, a few metres ahead and gone again at once: a card
// builds a thing the first time it is really drawn, and that must not be the first time a spell is cast.
const ahead = new THREE.Vector3();
function warmMagic() {
  camera.getWorldDirection(ahead).multiplyScalar(7).add(camera.position);
  for (let kind = 0; kind <= 7; kind++) fx.spawn({ kind, x: ahead.x + (kind - 3) * 0.2, y: ahead.y, z: ahead.z, vx: 0.1, life: 0.04, size: 0.05, alpha: 0.03 });
  flames.extra = [ahead.x, world.ground(ahead.x, ahead.z), ahead.z];
  beam.warm(ahead.clone().setY(ahead.y - 0.6), ahead);
  blast.warm(ahead.clone().setY(world.ground(ahead.x, ahead.z)));
  hole.warm(ahead.clone());
  twister.warm(ahead.clone().setY(world.ground(ahead.x, ahead.z)));
  time.warm();
  gather?.warm(ahead.clone());
  world.warm?.(true);
}
timings.warm = [];
for (let i = 0; i < (capture ? 3 : 6); i++) {
  const t = performance.now();
  if (i > 0) warmMagic();
  tick(1 / 60);
  if (!capture) { await gpuDone(); say('正在点亮草原'); await turn(); }
  timings.warm.push(Math.round(performance.now() - t));
}
world.warm?.(false);
lap('first frames');
await findGrade();
lap('its measure');

let last = performance.now();
function run() {
  last = performance.now();
  // (every frame also looks at the window's size itself, in case a resize was ever missed)
  const going = shown && (begun || titled) && !paused && !capture;
  // (stopped with a menu over it, sound goes on: the menu has sounds of its own, and the world is turned down under it)
  if (sound && !capture) { if (going || (menuUp && shown)) sound.wake(); else sound.sleep(); }
  renderer.setAnimationLoop(going ? () => {
    if (innerWidth !== fitW || innerHeight !== fitH || renderer.getPixelRatio() !== pixelRatio()) fitView();
    const now = performance.now(), elapsed = now - last;
    autoGrade(elapsed); sayGrade(now); countFrame(now); tick(elapsed / 1000); last = now;
  } : null);
}
fitView();
loaded = true;
run();
const hint = document.getElementById('hint');
if (capture) hint?.remove();
if (sound && capture) await sound.ready;
if (!capture) {
  // Stopped: when the window is left, when the mouse is let go (Esc is Patch's, and lets it go), on P, or on a pad's
  // Start. Never while Patch tests it: its window cannot hold the mouse.
  const pauseEl = document.getElementById('pause'), resume = document.getElementById('resume'), begin = document.getElementById('begin');
  const dom = renderer.domElement;
  let byPad = false, locked = false, device = 'keys';
  // what they are told follows what they last used: a pad left plugged in changes nothing for someone on the keys
  // (and a pad is shown as the kind it is: a PlayStation pad's shapes, or another's letters; `SET.pad` can say which)
  let padKind = 'xbox';
  const kind = () => (SET.pad === 'ps' || SET.pad === 'xbox' ? SET.pad : padKind);
  const G = (b) => glyph(kind(), b), dot = ' &middot; ';
  const keysTold = hint.innerHTML;
  const padTold = () => (duel
    ? `${G('ls')} 移动${dot}${G('rs')} 瞄准${dot}${G('south')} 跳跃，空中可再跳${dot}${G('r2')} 冲刺，配合 ${G('south')} 向上冲刺<br>${G('r1')} 点按施放闪电，长按蓄力火球${dot}${G('l2')} 护盾${dot}${G('west')} 石墙${dot}${G('north')} 引爆${dot}长按 ${G('l1')} 施放冰霜<br>${G('r3')} 切换视角${dot}${G('start')} 暂停`
    : `${G('ls')} 移动${dot}${G('rs')} 转动视角${dot}${G('r2')} 施法，可长按${dot}${G('l1')} ${G('r1')} 切换法术<br>${G('south')} 跳跃${dot}${G('east')} 冲刺${dot}按下 ${G('l3')} 奔跑${dot}${G('r3')} 切换视角${dot}${G('start')} 暂停`);
  let shownAs = '';
  const showDevice = () => {
    const as = device === 'pad' ? kind() : 'keys';
    if (as === shownAs) return;
    shownAs = as;
    hint.innerHTML = as === 'keys' ? keysTold : padTold();
    if (resetTip) { resetTip.querySelector('.k').innerHTML = as === 'keys' ? '<span class="pb pill">R</span>' : G('north'); resetTip.querySelector('.w').textContent = as === 'keys' ? '重置' : '长按重置'; }
    resume.innerHTML = as === 'keys' ? '点击继续' : `按 ${G('start')} 继续`;
    if (cutTip) cutTip.innerHTML = as === 'keys' ? '拖动鼠标划出斩线' : `按住 ${G('r2')}，用 ${G('rs')} 划出斩线`;
    if (duel) duel.device = as;
    menu?.foot(as === 'keys' ? `方向键移动${dot}Enter 确认${dot}Esc 返回` : `${G('dpad')} 移动${dot}${G('south')} 确认${dot}${G('east')} 返回`);
    if (menu?.shown) menu.draw();
    told();
  };
  const useDevice = (d) => { if (d !== device) device = d; showDevice(); };
  // (never while another player is being fought: their page goes on, and so must this)
  // (stopped, the menu is over it: to carry on, to see the controls, to change a setting, or to leave)
  const setPaused = (v) => {
    if (!begun || testing || v === paused || (v && net?.playing)) return;
    paused = v;
    if (menu) { menuUp = v; sound?.dull(v); if (v) page('pause'); else shut(); } else pauseEl.hidden = !v;
    if (v) { spells?.cancelPress(); padCast = false; }
    run();
  };
  // The title: the meadow alive behind the menu, the two wizards standing in the ring, the eye going slowly by.
  // (Where the game is a duel; the sandbox keeps its plain cover for now.)
  const titleOn = Boolean(duel) && !testing, online = Boolean(net?.available);
  const toTitle = (page = 'main') => {
    titled = true; free = titleEye; titleT = 0;
    document.body.classList.add('titled'); document.body.classList.remove('menued'); document.body.classList.toggle('blurred', page !== 'main');
    duel.held = true; duel.again(rulesKey);
    menuUp = true; deaf = true; duel.deaf = true; if (music) music.on = true; menu.show(page); run();
  };
  const fromTitle = () => {
    if (!titled) return;
    titled = false; free = null;
    document.body.classList.remove('titled', 'blurred');
    duel.held = false; menuUp = false; deaf = false; duel.deaf = false; if (music) music.on = false; menu?.hide();
  };
  leaveTitle = fromTitle;
  const start = (pad) => {
    if (begun) return;
    if (titled) { fromTitle(); duel.again(rulesKey); duel.forget(); }
    input.hush = true;
    begun = true; byPad = pad;
    title.classList.add('gone'); setTimeout(() => { if (begun) title.hidden = true; }, 1400);
    if (!pad && !testing) dom.requestPointerLock?.()?.catch?.(() => {});
    setTimeout(() => hint.classList.add('faded'), 12000);
    run();
  };
  // The ways in, and the rest of what the title's menu holds. A duel with a friend (a room of your own, and a link to
  // send them) and a quick match with whoever else is looking are there where another player can be fought (the game
  // is on Patch); practice against the rival the game makes, and the sandbox, are there anywhere.
  const lobby = document.getElementById('lobby'), grab = document.getElementById('grab');
  const WHY = { left: '对手已离开', lost: '连接已断开', room_full: '房间已满', room_not_found: '该对决已结束', room_needs_update: '请刷新页面后再加入' };
  let copied = null;
  // (in a game with the mouse let go and no menu up, they are told how to take it up again)
  const told = () => { if (grab) grab.hidden = !(begun && !paused && !locked && !menu?.shown && !testing && device !== 'pad'); };
  // (what is kept from one visit to the next)
  // (`volume`: how loud all of it is, 0 to 1 along its slider, 1 as made. `mouse`: how fast the mouse turns the view,
  // as a part of how it was made, 1 as made)
  const AS_MADE = { sound: true, music: true, piece: 'achaidh', menu: 'paper', behind: true, look: 2, pad: 'auto', volume: 1, mouse: 1, quality: 'auto', graphics: null, fps: false, wind: 'mixed' };
  const SET = { ...AS_MADE };
  // The mouse's slider: from a tenth of how it was made to three times it, in steps that are finer below it (a
  // mouse that counts many dots to the inch wants far less; few want more). As made stands near its middle.
  const MOUSE = [...Array.from({ length: 19 }, (_, i) => 10 + 5 * i), ...Array.from({ length: 20 }, (_, i) => 110 + 10 * i)];
  const mouseAt = () => { let best = 0; MOUSE.forEach((v, i) => { if (Math.abs(v - SET.mouse * 100) < Math.abs(MOUSE[best] - SET.mouse * 100)) best = i; }); return best; };
  const MENUS = [['paper', '翻纸声'], ['clicks', '轻按声'], ['balafon', '木琴声'], ['off', '关闭']];
  const WINDS = [['mixed', '混合'], ['click', '单击'], ['hold', '长按']];
  const windAt = () => WINDS.findIndex(([k]) => k === SET.wind);
  try { Object.assign(SET, JSON.parse(localStorage.getItem('small-magic.settings') ?? '{}')); } catch { /* nothing kept */ }
  if (!GRADES.includes(SET.quality)) SET.quality = 'auto';
  SET.graphics = graphicsOf(SET.graphics);
  if (!(SET.volume >= 0 && SET.volume <= 1)) SET.volume = 1;
  if (!(SET.mouse >= 0.1 && SET.mouse <= 3)) SET.mouse = 1;
  if (windAt() < 0) SET.wind = AS_MADE.wind;
  const LOOK = [0.6, 0.8, 1, 1.3, 1.7], LOOKS = ['很慢', '较慢', '默认', '较快', '很快'], look0 = input.sensitivity;
  let qualityWas = null;
  const settle = () => {
    showFps(SET.fps);
    // (the measure of quality: what Settings says; at `auto` the game finds it for itself, and chosen afresh it begins again from all of it)
    if (!grade.fixed && GRADES.includes(SET.quality)) { qualityWas = SET.quality; grade.auto = false; regrade(SET.quality, SET.graphics); }
    else if (!grade.fixed && SET.quality !== qualityWas) {
      const first = qualityWas === null; qualityWas = SET.quality;
      // 菜单里不连续重画测试帧，继续游戏时按真实帧间隔重新选择。
      grade.auto = true; if (!first) regrade('high'); auto.left = 600; auto.frames.length = 0; auto.slow = 0;
    }
    // (half way along its slider is about half as loud to the ear, which is a quarter of the signal)
    const loud = SET.volume * SET.volume;
    if (sound) { sound.quiet = !SET.sound; sound.master = loud; }
    if (music) { music.quiet = !SET.sound; music.off = !SET.music; music.piece = SET.piece; music.master = loud; }
    if (hymn) { hymn.off = !SET.music; hymn.master = loud; }
    if (anthem) { anthem.off = !SET.music; anthem.master = loud; }
    input.sensitivity = look0 * (LOOK[SET.look] ?? 1) * SET.mouse; input.padLook = LOOK[SET.look] ?? 1;
    if (spells) spells.windMode = SET.wind;
    try { localStorage.setItem('small-magic.settings', JSON.stringify(SET)); } catch { /* nowhere to keep it */ }
  };
  // (what only ?dev can change is as made for everyone else, whatever was kept from a visit with ?dev)
  if (!dev) { SET.menu = 'paper'; SET.look = 2; }
  // The title's music (music.js): on while the title is up, and waiting for the first key or click as all sound must.
  const music = !testing && !q.has('nosound') && !q.has('nomusic') ? createMusic() : null;
  if (music) { for (const what of ['pointerdown', 'keydown']) addEventListener(what, () => music.wake()); onQuiet = (v) => { SET.sound = !v; music.quiet = v; }; }
  lab.music = music; lab.sound = sound;
  if (!testing) { third = Boolean(SET.behind) && !q.has('first'); settle(); }
  const BACK = { do: 'back', text: '返回' };
  const qualityLabel = () => grade.fixed ? gradeName(grade.name) : SET.quality === 'auto' ? `${gradeName('auto')}（${gradeName(grade.name)}）` : `${gradeName(SET.quality)}${Object.keys(SET.graphics ?? {}).length ? '（自定义）' : ''}`;
  const choice = (command, text, current, options, extra = {}) => ({
    do: command, text, current, options, value: options.find(([value]) => value === current)?.[1] ?? options[0][1], ...extra,
  });
  const setting = (field, text, options, { do: command = field, current = SET[field], off } = {}) => choice(command, text, current, options, { setting: field, off });
  const SWITCH = [[true, '开启'], [false, '关闭']];
  const PRESETS = ['auto', ...GRADES.slice().reverse()].map((name) => [name, gradeName(name)]);
  const { distance, ...graphicChoices } = GRAPHICS;
  const distanceStops = distance.values.map(distance.label);
  const near = distance.values[0], far = distance.values.at(-1);
  const key = (k, what) => `<i>${k}</i><span>${what}</span>`;
  const pages = {
    main: () => ({
      text: net?.state.why ? `<p><b>${WHY[net.state.why] ?? '无法连接'}</b></p>` : '',
      lines: [
        { do: 'sandbox', text: '沙盒' },
        { do: 'friend', text: '与好友对决', off: !online },
        { do: 'quick', text: '快速匹配', off: !online },
        { do: 'practise', text: '单人练习' },
        dev && { do: 'rules', text: '规则', value: duelRuleName(rulesKey) },
        { do: 'controls', text: '操作说明' },
        { do: 'settings', text: '设置' },
        { do: 'credits', text: '制作名单' },
      ],
      after: online ? '' : '<p class="small">联机对决需要通过 Patch 游玩</p>',
    }),
    friend: () => ({ title: '与好友对决', text: `<p>把邀请链接发给好友</p>${copied && !copied.copied ? `<p class="link">${copied.link}</p>` : ''}`, lines: [{ do: 'copy', text: copied?.copied ? '链接已复制' : '复制链接' }, BACK] }),
    // (nobody may be looking just then: the wait can be spent against the game's own rival, and the match begins
    // over it when someone comes)
    quick: () => ({ title: '快速匹配', text: '<p>正在寻找对手</p>', lines: [{ do: 'warmup', text: '边等边练习' }, BACK] }),
    joining: () => ({ title: '与好友对决', text: '<p>正在加入房间</p>', lines: [] }),
    rules: () => ({ title: '规则', text: '<p class="small">选择本场对决使用的测试规则</p>', lines: [...Object.keys(duel.sets).map((k) => ({ do: 'pick', rules: k, text: duelRuleName(k), on: k === rulesKey })), BACK] }),
    controls: () => ({
      title: '操作说明',
      text: `<div class="keys">${(device === 'pad' ? (duel
        ? [[G('ls'), '移动'], [G('rs'), '瞄准'], [G('south'), '跳跃，空中可再跳'], [G('r2'), `冲刺，按住 ${G('south')} 可向上冲刺`], [`点按 ${G('r1')}`, '闪电'], [`长按 ${G('r1')}`, '火球，蓄力越久威力越大'], [G('l2'), '护盾'], [G('west'), '石墙'], [G('north'), '引爆'], [`长按 ${G('l1')}`, '冰霜'], [G('r3'), '切换视角'], [G('start'), '暂停']]
        : [[G('ls'), '移动'], [G('rs'), '转动视角'], [G('l3'), '奔跑'], [G('south'), '跳跃'], [G('east'), `冲刺，按住 ${G('south')} 可向上冲刺`], [G('r2'), '施法，可长按'], [`${G('l1')} ${G('r1')}`, '切换法术'], [`按住 ${G('r2')} 并转动 ${G('rs')}`, '防御：铺设晶格，松开固化'], [G('l2'), '取消斩切或护盾绘制'], [`长按 ${G('r2')} 再松开`, '茈：蓄力贯穿；伏魔御厨子：展开领域，再按收拢'], [`长按 ${G('north')}`, '重置草原'], [G('r3'), '切换视角'], [G('start'), '暂停']])
        : duel ? [['W A S D', '移动'], ['Space', '跳跃，空中可再跳'], ['Shift', '冲刺，配合 Space 向上冲刺'], ['点按鼠标左键', '闪电'], ['长按鼠标左键', '火球，蓄力越久威力越大'], ['鼠标右键', '护盾'], ['F', '石墙'], ['Q 或滚轮键', '引爆'], ['长按 E', '冰霜'], ['V', '切换视角'], ['P 或 Esc', '暂停'], ['M', '开关声音']]
        : [['W A S D', '移动'], ['Shift', '冲刺，配合 Space 向上冲刺，长按奔跑'], ['Space', '跳跃'], ['鼠标左键', '施法，可长按'], ['数字键、- = [ ] 或滚轮', '切换法术'], ['9：点按，再拖动鼠标', '斩切：划出斩线后松开施放'], ['=：按住左键拖动', '防御：铺设晶格，松开固化'], ['鼠标右键', '取消斩切或护盾绘制'], ['[：长按左键再松开', '茈：蓄力后贯穿瞄准方向'], [']：长按左键再松开', '伏魔御厨子：展开领域，再按收拢'], ['0：面朝太阳，长按左键', '聚岩：松开后让岩球坠落'], ['-：长按左键', '天顶：瞄准后松开投掷'], ['R', '重置草原'], ['V', '切换视角'], ['P 或 Esc', '暂停'], ['M', '开关声音'], ['H', '显示或隐藏操作提示']]).map(([a, b]) => key(a, b)).join('')}</div>`,
      lines: [BACK],
    }),
    settings: () => ({
      title: '设置',
      lines: [
        setting('sound', '声音', SWITCH),
        { do: 'volume', text: '音量', slide: SET.volume, home: 1, value: `${Math.round(SET.volume * 100)}%`, off: !SET.sound },
        dev && setting('menu', '菜单音效', MENUS, { do: 'menus', off: !SET.sound }),
        music && setting('music', '音乐', SWITCH),
        music && !begun && setting('piece', '曲目', music.pieces.map(({ id, name }) => [id, name]), { off: !SET.music || !SET.sound }),
        setting('behind', '视角', [[true, '第三人称'], [false, '第一人称']], { do: 'view', current: third }),
        { do: 'graphics', text: '画质', value: qualityLabel() },
        setting('fps', '帧率', [[true, '显示'], [false, '隐藏']]),
        { do: 'mouse', text: '鼠标灵敏度', slide: mouseAt() / (MOUSE.length - 1), home: MOUSE.indexOf(100) / (MOUSE.length - 1), value: `${MOUSE[mouseAt()]}%` },
        dev && setting('look', '视角转动速度', LOOKS.map((label, i) => [i, label]), { current: LOOKS[SET.look] ? SET.look : 2 }),
        setting('pad', '手柄按键样式', KINDS, { do: 'padkind' }),
        setting('wind', '烈风施法', WINDS),
        { do: 'defaults', text: '恢复默认设置' },
        BACK,
      ],
    }),
    graphics: () => ({
      title: '画质',
      after: grade.fixed ? '<p class="small">当前画质由网址参数指定。</p>' : `<p class="small">渲染距离：拖动后松手应用，或用左右方向键调整后确认。${SET.quality === 'auto' ? '调整单项会以当前档位为基准，切换为手动设置。' : ''}</p>`,
      lines: [
        choice('quality', '画质预设', SET.quality, PRESETS, { value: qualityLabel(), off: grade.fixed }),
        { do: 'graphic-distance', option: 'distance', text: distance.text, value: distance.label(grade.distance), slide: (grade.distance - near) / (far - near), home: 1, stops: distanceStops, off: grade.fixed },
        ...Object.entries(graphicChoices).map(([option, spec]) => choice(`graphic-${option}`, spec.text, grade[option], spec.values.map((v) => [v, spec.label(v)]), { option, value: spec.label(grade[option]), off: grade.fixed })),
        BACK,
      ],
    }),
    // (in a game: stopped, or, against another player, only the mouse let go, for their page goes on)
    pause: () => ({
      title: net?.playing ? '' : '已暂停', esc: 'resume',
      lines: [{ do: 'resume', text: '继续游戏' }, { do: 'controls', text: '操作说明' }, { do: 'settings', text: '设置' }, { do: 'leave', text: net?.playing ? '离开对决' : '返回标题画面' }],
    }),
    credits: () => ({
      title: '制作名单',
      text: '<p><b>《小小魔法》</b>由 blendi 使用 Patch 制作。</p><p>配乐《Achaidh Cheide》《Enchanted Valley》和《Evening Fall (Harp)》由 Kevin MacLeod（incompetech.com）创作，采用知识共享署名 4.0 许可（creativecommons.org/licenses/by/4.0）。</p><p>聚岩的合唱《Agnus Dei X》由 Kevin MacLeod 创作，采用同一许可。天顶的配乐《Fate and Fortune》由 Scott Buckley（www.scottbuckley.com.au）创作，采用 CC BY 4.0 许可。</p><p>草原、法杖、法术与法阵由代码生成。法术徽章和生命值边框由图像生成模型绘制。</p><p>巫师模型及其动作来自 Mixamo。录音素材来自 Sonniss GDC Game Audio Bundles。</p><p>游戏使用 three.js，破坏效果使用 Steven Bobyn 制作的 three-avbd。</p>',
      lines: [BACK],
    }),
  };
  // Looking for a rival while practising: said on the page, and what it says when one comes.
  let warming = false, seekT = 0;
  const seek = document.getElementById('seek');
  const seekSay = (text, ms = 0) => { if (!seek) return; clearTimeout(seekT); seek.hidden = !text; seek.textContent = text ?? ''; seek.classList.toggle('here', ms > 0); if (ms) seekT = setTimeout(() => { seek.hidden = true; }, ms); };
  const page = (to) => { document.body.classList.toggle('blurred', to !== 'main' && !net?.playing); document.body.classList.toggle('menued', begun); if (begun) { deaf = true; if (duel) duel.deaf = true; spells?.cancelPress(); } menu.show(to); told(); };
  // (the menu taken off a game that goes on: the keys are the wizard's again, and nothing typed meanwhile is cast)
  const shut = () => { menu.hide(); document.body.classList.remove('blurred', 'menued'); deaf = false; input.hush = true; if (duel) { duel.deaf = false; duel.forget(); } told(); };
  // Out of a game, back to the title. (The sandbox is a different loading of the page: it is left by loading the other.)
  const leave = () => {
    if (!duel) { const u = new URL(location.href); u.searchParams.delete('sandbox'); location.href = u.toString(); return; }
    if (net?.playing || warming) net.leave();
    warming = false; seekSay(null);
    begun = false; paused = false; menuUp = false; sound?.dull(false); document.exitPointerLock?.();
    if (net) net.state.why = null;
    toTitle('main');
  };
  const menu = !testing ? createMenu({
    root: lobby, name: '<span class="logo">小小魔法</span>', under: duel ? '巫师对决' : `一片草原 · ${SPELLS.length} 种法术`, pages,
    hear: (what, l) => { if (l?.do !== 'menus') sound?.cue('menu', { set: SET.menu, what: what === 'choose' && ['practise', 'friend', 'quick', 'sandbox'].includes(l?.do) ? 'start' : what }); },
    act: (l, from) => {
      const act = l.do;
      if (act === 'resume') { dom.requestPointerLock?.()?.catch?.(() => {}); if (net?.playing) shut(); else setPaused(false); return; }
      if (act === 'leave') return leave();
      if (act === 'practise') start(device === 'pad');
      else if (act === 'friend') { copied = null; net.friend(); }
      else if (act === 'quick') net.quick();
      else if (act === 'warmup') { warming = true; seekSay('正在寻找对手'); start(device === 'pad'); }
      else if (act === 'copy') net.invite().then((r) => { copied = r; menu.draw(); });
      else if (act === 'sandbox') { const u = new URL(location.href); u.searchParams.set('sandbox', ''); location.href = u.toString().replace('sandbox=', 'sandbox'); }
      else if (act === 'pick') pickRules(l.rules);
      else if (l.setting) {
        SET[l.setting] = l.selected;
        if (l.setting === 'behind') third = SET.behind;
        settle();
        if (l.setting === 'pad') showDevice();
        if (l.setting === 'menu') setTimeout(() => sound?.cue('menu', { what: 'choose', set: SET.menu }), 260);
        menu.draw();
      }
      else if (act === 'quality') { SET.quality = l.selected; SET.graphics = null; settle(); menu.draw(); }
      else if (l.option && Object.hasOwn(GRAPHICS, l.option)) {
        const { option } = l;
        const value = option === 'distance' ? distance.values[Math.round(l.to * (distance.values.length - 1))] : l.selected;
        if (value === grade[option]) return;
        if (SET.quality === 'auto') SET.quality = grade.name;
        SET.graphics ??= {};
        if (value === gradeNamed(SET.quality)[option]) delete SET.graphics[option]; else SET.graphics[option] = value;
        settle();
        if (option !== 'distance') menu.draw();
      }
      else if (act === 'volume') { const v = Math.min(1, Math.max(0, Math.round((l.to !== undefined ? l.to : SET.volume + 0.05 * l.by) * 20) / 20)); if (v !== SET.volume) { SET.volume = v; settle(); menu.draw(); } }
      else if (act === 'mouse') { const n = MOUSE.length - 1, i = Math.min(n, Math.max(0, l.to !== undefined ? Math.round(l.to * n) : mouseAt() + l.by)); if (MOUSE[i] / 100 !== SET.mouse) { SET.mouse = MOUSE[i] / 100; settle(); menu.draw(); } }
      // (all of Settings as it was made; what only ?dev shows is left as it is)
      else if (act === 'defaults') { Object.assign(SET, AS_MADE, dev ? { menu: SET.menu, look: SET.look } : null); third = SET.behind; settle(); showDevice(); menu.draw(); }
      else if (act === 'back') { if (from === 'graphics') page('settings'); else if (!begun && (net?.state.phase === 'waiting' || net?.state.phase === 'joining')) net.leave(); else page(begun ? 'pause' : 'main'); }
      else if (pages[act]) page(act);
    },
  }) : null;
  lab.menu = menu;
  showDevice();
  // (what the menu shows follows what is going on with the other player)
  const draw = () => {
    if (!menu || !titled) return;
    const s = net.state, on = menu.page;
    const want = s.phase === 'joining' ? 'joining' : s.phase === 'waiting' ? (s.mode === 'quick' ? 'quick' : 'friend') : ['friend', 'quick', 'joining'].includes(on) ? 'main' : on;
    if (want !== on) page(want); else menu.draw();
  };
  // Which rules: kept from one visit to the next; in a duel, the keys 5 6 7 8 9 0 change them (the room's maker's do, for both).
  const KEYS = { Digit5: 'duel', Digit6: 'blast', Digit7: 'now', Digit8: 'ring', Digit9: 'fade', Digit0: 'spark' };
  let rulesKey = q.get('rules') ?? 'duel';
  try { if (dev && !q.has('rules')) rulesKey = localStorage.getItem('duel-rules-3') ?? 'duel'; } catch { /* nowhere to keep it */ }
  if (!duel?.sets[rulesKey]) rulesKey = 'duel';
  const pickRules = (key) => {
    rulesKey = key;
    try { localStorage.setItem('duel-rules-3', key); } catch { /* nowhere to keep it */ }
    if (net.playing) net.setRules(key); else { net.setRules(key); duel.again(key); }
    draw();
  };
  if (duel) { net.setRules(rulesKey); duel.use(rulesKey); }
  onNet = (s) => {
    if (warming && s.phase === 'playing') {
      // a rival has come while the wait was being spent practising: the match begins over the practice, from its
      // first round, whatever was going on (a menu up, the game stopped)
      warming = false;
      seekSay('已找到对手', 3200);
      if (paused) setPaused(false);
      if (menu?.shown) shut();
      input.hush = true; duel.forget();
    } else if (warming && s.phase !== 'waiting' && s.phase !== 'joining') {
      // (the looking came to nothing: the practice goes on as plain practice)
      warming = false; seekSay(null);
    } else if (s.phase === 'playing' && !begun) {
      // the other player is here: the title goes, and the page runs whatever the mouse is doing
      fromTitle(); input.hush = true;
      begun = true; paused = false; pauseEl.hidden = true;
      title.classList.add('gone'); setTimeout(() => { if (begun) title.hidden = true; }, 1400);
      dom.requestPointerLock?.()?.catch?.(() => {});
      run();
    } else if (begun && s.phase === 'idle' && s.why) {
      // the duel ended under them: back to the title, which says why
      begun = false; document.exitPointerLock?.();
      paused = false; menuUp = false; sound?.dull(false);
      if (titleOn) toTitle('main'); else { title.hidden = false; title.classList.remove('gone'); run(); }
    }
    draw(); told();
  };
  addEventListener('blur', () => setPaused(true));
  document.addEventListener('visibilitychange', () => { shown = !document.hidden; if (music) music.hidden = document.hidden; if (document.hidden) setPaused(true); else { redrawStill(); run(); } });
  document.addEventListener('pointerlockchange', () => {
    const now = document.pointerLockElement === dom;
    if (locked && !now && !byPad) setPaused(true);
    // (against another player nothing stops: the menu is only laid over the fight, and goes when the mouse is taken up)
    if (menu && begun && net?.playing) { if (locked && !now) page('pause'); else if (now && menu.shown) shut(); }
    locked = now; if (now) byPad = false; told();
  });
  addEventListener('keydown', (e) => {
    useDevice('keys');
    if (e.code === 'KeyH' && !menu?.editing) hint.classList.toggle('off');
    if (!begun) { if (titleOn) { if (menu.key(e)) e.preventDefault(); } else if (!['F11', 'F12'].includes(e.code) && !e.ctrlKey && !e.metaKey && !e.altKey) start(false); return; }
    // (a menu over the game takes the keys; P carries on as it stopped)
    if (menu?.shown) {
      if (e.code === 'KeyP' && !e.repeat) {
        if (menu.editing) menu.key({ code: 'Escape' });
        else if (paused) setPaused(false);
        else if (net?.playing) shut();
      } else if (menu.key(e)) e.preventDefault();
      return;
    }
    // (P stops the game; against another player nothing can stop, and it only lets the mouse go and lays the menu over the fight)
    if (e.code === 'KeyP' && !e.repeat) { if (net?.playing) { document.exitPointerLock?.(); if (menu) page('pause'); } else setPaused(!paused); }
    if (e.code === 'KeyV' && !e.repeat) third = !third;
    if (e.code === 'KeyR' && !e.repeat && spells && begun && !paused) resetMeadow();
    // (which rules: against the game's own rival, anyone's keys; against a player, the room's maker's)
    if (dev && duel && KEYS[e.code] && !e.repeat && (!net.playing || net.state.maker)) pickRules(KEYS[e.code]);
  });
  addEventListener('mousedown', () => { useDevice('keys'); if (!begun) { if (!titleOn) start(false); } else if (paused) { if (!menu) { dom.requestPointerLock?.()?.catch?.(() => {}); setPaused(false); } } else if (!locked && !menu?.shown && !testing) dom.requestPointerLock?.()?.catch?.(() => {}); });
  // A pad, looked at every frame, even while the game is stopped: any of its buttons says it is what is in hand; in a
  // menu its d-pad or left stick moves, its bottom button chooses and its right one goes back; and Start stops the
  // game and starts it again (against another player, lays the menu over the fight and takes it off).
  const was = { start: false, south: false, east: false, way: 0, since: 0, side: 0, sideSince: 0, last: performance.now() };
  const padWatch = () => {
    const pad = testing || q.has('nopad') ? null : padNow();
    const now = performance.now(), dt = (now - was.last) / 1000; was.last = now;
    const down = (i) => Boolean(pad?.buttons[i]?.pressed);
    const any = Boolean(pad?.buttons.some((b, i) => i !== 16 && (b.pressed || b.value > 0.4))), tilt = pad ? Math.max(...pad.axes.slice(0, 4).map(Math.abs)) : 0;
    if (pad && (any || tilt > 0.5)) { padKind = kindOf(pad.id); useDevice('pad'); if (begun) byPad = true; }
    if (any && !begun && !titleOn) start(true);
    const startDown = down(9), south = down(0), east = down(1);
    if (menu?.shown) {
      // (held, a way goes on being stepped: after a moment, and then quickly)
      const ay = pad?.axes[1] ?? 0, way = down(12) || ay < -0.6 ? -1 : down(13) || ay > 0.6 ? 1 : 0;
      if (way !== was.way) { was.since = 0; if (way) menu.key({ code: way < 0 ? 'ArrowUp' : 'ArrowDown' }); }
      else if (way) { was.since += dt; if (was.since > 0.42) { was.since -= 0.13; menu.key({ code: way < 0 ? 'ArrowUp' : 'ArrowDown' }); } }
      was.way = way;
      // (and left or right moves a slider, a step at a time and then, held, quickly)
      const ax = pad?.axes[0] ?? 0, side = way ? 0 : down(14) || ax < -0.6 ? -1 : down(15) || ax > 0.6 ? 1 : 0;
      if (side !== was.side) { was.sideSince = 0; if (side) menu.key({ code: side < 0 ? 'ArrowLeft' : 'ArrowRight' }); }
      else if (side) { was.sideSince += dt; if (was.sideSince > 0.36) { was.sideSince -= 0.07; menu.key({ code: side < 0 ? 'ArrowLeft' : 'ArrowRight', repeat: true }); } }
      was.side = side;
      if (south && !was.south) menu.key({ code: 'Enter' });
      else if (east && !was.east) menu.key({ code: 'Escape' });
      else if (startDown && !was.start && begun) {
        if (menu.editing) menu.key({ code: 'Escape' });
        else if (paused) setPaused(false);
        else if (net?.playing) shut();
      }
    } else if (begun && startDown && !was.start) { byPad = true; if (net?.playing) page('pause'); else setPaused(true); }
    was.start = startDown; was.south = south; was.east = east;
    requestAnimationFrame(padWatch);
  };
  requestAnimationFrame(padWatch);
  // (with a pad plugged in, they are told it can begin the game too)
  addEventListener('gamepadconnected', () => { if (!testing) begin.textContent = '点击或按任意手柄键开始'; });
  // Patch may ask for less to be drawn on a PC that struggles: it lowers the pixel ratio the page sees, so the view is fitted again
  window.patch?.addEventListener?.('qualitychange', fitView);
  // ready: the bar is full, and they are asked to begin
  ready = true;
  bar?.style.setProperty('--p', 1);
  loading?.remove();
  if (begin) begin.hidden = titleOn;
  // (a duel: the cover goes, and there is the meadow with the menu over it)
  if (titleOn) { title.classList.add('gone'); setTimeout(() => { title.hidden = true; }, 1400); toTitle('main'); }
  if (testing) start(false);
  // (Patch's test holds the walking keys for a few seconds, several times over, and looks for the picture moving each
  // time: so once they have been let go a while, the duel is begun again, and he walks from his own end each time and
  // not into the ring's edge.)
  if (testing && duel) {
    const walk = new Set(); let idle = 0, from = null;
    addEventListener('keydown', (e) => { if (['KeyW', 'ArrowUp'].includes(e.code)) walk.add(e.code); });
    addEventListener('keyup', (e) => walk.delete(e.code));
    setInterval(() => {
      if (!begun || duel.game.phase !== 'fight') { from = null; idle = 0; return; }
      from ??= { x: walker.feet.x, z: walker.feet.z };
      idle = walk.size ? 0 : idle + 0.25;
      if (idle >= 2 && Math.hypot(walker.feet.x - from.x, walker.feet.z - from.z) > 3) { from = null; idle = 0; duel.again(rulesKey); }
    }, 250);
  }
  // (opened from a friend's link: straight into their room)
  net?.launched().then((code) => { if (code) net.join(code); });
}
lab.reset = resetMeadow;
lab.ready = true;
// for the measuring tools
window.__block = { ready: true, timings, set() {} };
// (the measuring tools go straight in)
lab.begin = () => { if (!begun) { leaveTitle?.(); begun = true; title?.remove(); run(); } };
