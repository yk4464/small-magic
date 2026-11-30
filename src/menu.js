// The title's menu: the game's name, and under it one line of choices down the left of the view, so that the meadow
// has the rest. A small light marks the choice. It is told what its pages are and nothing else: each page is asked
// for afresh whenever it is drawn (`pages[name]()`), and gives back
//   title   a word for the page, written small under the name ('' on the first page)
//   text    what is written above its choices (HTML), if anything
//   lines   its choices: { do, text, value, off, on, rules }
//             do      what choosing it does (handed to `act`); 'back' is also what Esc does
//             value   what it is set to now, written beside it
//             off     it cannot be chosen (and is passed over)
//             on      it is the one in force (of a list to pick one from)
//             slide   it is a slider, and this is where its mark stands along it (0 to 1). It is not chosen: left
//                     and right (or A and D) hand it to `act` with `by` (-1 or 1), and the mouse, pressed or drawn
//                     along it, with `to` (0 to 1). `home`: where along it it stands as made (a notch is cut there)
//             options 离散选项的 [值, 文案] 列表，current 是当前值；确认后通过 selected 传给 act
//             stops   需要确认的滑杆各档文案；预览只更新菜单，确认时通过 to 传给 act
//   after   what is written under them (HTML)
//   esc     what Esc does here, if not 'back' (the name of one of its choices' `do`)
// Moved by the arrows or W and S, chosen by Enter or Space, left by Esc; or by the mouse. `hear(what)` is told of
// every move, choice and going back, for whoever makes a sound of it.
export function createMenu({ root, name, under = '', pages, act, hear = () => {} }) {
  let page = null, at = 0, lines = [], esc = 'back', drawn = '', had = [];
  let drop = null, draft = null, drag = null;
  const kept = {};
  const choicesId = `${root.id}-choices`;
  root.innerHTML = `<div class="col"><h1>${name}</h1><div class="under">${under}</div><div class="page"></div><div class="body"></div></div><div class="foot">方向键移动 &middot; Enter 确认 &middot; Esc 返回</div><div class="choice-layer" hidden><div class="choices" id="${choicesId}" role="listbox" tabindex="-1"></div></div>`;
  const el = { page: root.querySelector('.page'), body: root.querySelector('.body'), foot: root.querySelector('.foot') };
  el.layer = root.querySelector('.choice-layer');
  el.choices = root.querySelector('.choices');
  const can = (i) => lines[i] && !lines[i].off;
  const button = (i) => el.body.querySelector(`button[data-i="${i}"]`);
  const pc = (v) => `${(Math.min(1, Math.max(0, v)) * 100).toFixed(2)}%`;
  const inner = (l, i) => {
    const stop = draft?.i === i ? draft.stop : null;
    const slide = stop === null ? l.slide : stop / (l.stops.length - 1);
    const value = stop === null ? l.value : l.stops[stop];
    return `${slide !== undefined ? `<span class="name">${l.text}</span><span class="bar">${l.home !== undefined ? `<b style="left:${pc(l.home)}"></b>` : ''}<i style="width:${pc(slide)}"></i></span>` : l.text}${value ? `<small>${value}</small>` : ''}${l.options ? '<span class="chevron" aria-hidden="true"></span>' : ''}`;
  };
  function mark() {
    for (const b of el.body.querySelectorAll('button[data-i]')) {
      const i = Number(b.dataset.i);
      b.classList.toggle('at', i === at);
      if (lines[i].options) b.setAttribute('aria-expanded', String(drop?.i === i));
    }
  }
  function draw() {
    if (!page || !pages[page]) return;
    const p = pages[page]();
    lines = (p.lines ?? []).filter(Boolean); esc = p.esc ?? 'back';
    // (where it was left; or, the first time, on the one in force, if the page is a list to pick one from)
    at = kept[page] ?? Math.max(0, lines.findIndex((l) => l.on));
    if (!can(at)) { const i = lines.findIndex((l) => !l.off); at = i < 0 ? 0 : i; }
    el.page.textContent = p.title ?? '';
    // (the same page with other values on it: its lines are changed where they stand, so that the one chosen does not
    // settle into its place again each time, and a slider can be drawn along while it is redrawn under the mouse)
    const sig = `${page}|${lines.map((l) => `${l.do ?? ''}:${l.rules ?? ''}:${l.slide !== undefined}:${Boolean(l.options)}`).join(',')}|${p.text ?? ''}|${p.after ?? ''}`;
    const htmls = lines.map(inner);
    if (sig === drawn) el.body.querySelectorAll('button[data-i]').forEach((b, i) => { const l = lines[i]; if (had[i] !== htmls[i]) b.innerHTML = htmls[i]; b.disabled = Boolean(l.off); b.classList.toggle('on', Boolean(l.on)); });
    else el.body.innerHTML = `${p.text ?? ''}<div class="list">${lines.map((l, i) => `<button data-i="${i}"${l.do ? ` data-do="${l.do}"` : ''}${l.rules ? ` data-rules="${l.rules}"` : ''}${l.off ? ' disabled' : ''}${l.options ? ` aria-haspopup="listbox" aria-controls="${choicesId}"` : ''} class="${l.on ? 'on' : ''}${l.slide !== undefined ? ' slider' : ''}">${htmls[i]}</button>`).join('')}</div>${p.after ?? ''}`;
    drawn = sig; had = htmls;
    mark();
    if (drop) placeDrop();
  }
  function go(to) {
    if (to === at || !can(to)) return;
    cancelDraft();
    at = to; kept[page] = at; mark(); hear('move');
  }
  function step(by) {
    for (let k = 1; k <= lines.length; k++) {
      const i = (at + by * k + lines.length * k) % lines.length;
      if (can(i)) { go(i); button(i).scrollIntoView({ block: 'nearest' }); return; }
    }
  }
  function placeDrop() {
    const b = button(drop.i), body = el.body.getBoundingClientRect(), panel = el.choices;
    const gap = 4;
    panel.style.minWidth = `${b.offsetWidth}px`;
    panel.style.maxHeight = `${Math.max(0, body.height - b.offsetHeight - gap)}px`;
    const height = panel.offsetHeight;
    // 选项浮在滚动区外。腾出底部空间，让靠近列表末尾的选项也能向下展开。
    el.body.style.setProperty('--choice-space', `${height + gap}px`);
    const row = b.getBoundingClientRect();
    el.body.scrollTop += Math.min(row.top - body.top, Math.max(0, row.bottom + gap + height - body.bottom));
    const anchor = b.getBoundingClientRect();
    panel.style.left = `${Math.max(gap, Math.min(anchor.left, root.clientWidth - panel.offsetWidth - gap))}px`;
    panel.style.top = `${anchor.bottom + gap}px`;
  }
  function markDrop(i, reveal = false) {
    drop.at = i;
    for (const option of el.choices.children) option.classList.toggle('at', option === el.choices.children[i]);
    const option = el.choices.children[i];
    el.choices.setAttribute('aria-activedescendant', option.id);
    if (reveal) option.scrollIntoView({ block: 'nearest' });
  }
  function openDrop(i, l) {
    go(i);
    const selected = l.options.findIndex(([value]) => value === l.current);
    drop = { i, at: 0, scroll: el.body.scrollTop };
    el.choices.setAttribute('aria-label', l.text);
    el.choices.innerHTML = l.options.map(([, label], j) => `<div id="${choicesId}-${j}" data-choice="${j}" role="option" aria-selected="${j === selected}">${label}</div>`).join('');
    el.layer.hidden = false;
    el.body.inert = true;
    mark();
    placeDrop();
    el.choices.focus({ preventScroll: true });
    markDrop(Math.max(0, selected), true);
  }
  function closeDrop(restoreFocus = true) {
    if (!drop) return;
    const { i, scroll } = drop;
    drop = null;
    el.layer.hidden = true;
    el.body.inert = false;
    el.body.style.removeProperty('--choice-space');
    el.body.scrollTop = scroll;
    mark();
    if (restoreFocus) button(i)?.focus({ preventScroll: true });
  }
  function pick(i) {
    const l = lines[drop.i], option = l.options[i];
    if (!option) return;
    closeDrop();
    hear('choose', l);
    act({ ...l, selected: option[0] }, page);
  }
  function choose(i = at) {
    const l = lines[i];
    if (!l || l.off) return;
    if (l.slide !== undefined) {
      if (draft?.i === i) commitDraft();
      return;
    }
    kept[page] = i;
    if (l.options) { openDrop(i, l); return; }
    hear(l.do === 'back' ? 'back' : 'choose', l);
    act(l, page);
  }
  // A slider moved a step by a key; and set by the mouse, to where along it the mouse is.
  let ticked = 0;
  const tick = () => { const now = performance.now(); if (now - ticked > 70) { ticked = now; hear('move'); } };
  function preview(i, stop) {
    const l = lines[i], next = Math.min(l.stops.length - 1, Math.max(0, stop));
    if (draft?.i === i && draft.stop === next) return;
    draft = { i, stop: next };
    const b = button(i);
    b.querySelector('.bar i').style.width = pc(next / (l.stops.length - 1));
    b.querySelector('small').textContent = l.stops[next];
    had[i] = inner(l, i);
  }
  function cancelDraft() {
    if (!draft) return;
    draft = null;
    draw();
  }
  function commitDraft() {
    const { i, stop } = draft, l = lines[i];
    draft = null;
    act({ ...l, to: stop / (l.stops.length - 1) }, page);
    draw();
  }
  function slide(by) {
    const l = lines[at];
    if (!l || l.off || l.slide === undefined) return false;
    kept[page] = at;
    if (l.stops) preview(at, (draft?.stop ?? Math.round(l.slide * (l.stops.length - 1))) + by);
    else act({ ...l, by }, page);
    tick();
    return true;
  }
  function slideTo(i, e) {
    const bar = button(i)?.querySelector('.bar'), l = lines[i];
    if (!bar || !l || l.off || l.slide === undefined) return;
    const r = bar.getBoundingClientRect();
    const to = Math.min(1, Math.max(0, (e.clientX - r.left) / Math.max(1, r.width)));
    if (l.stops) preview(i, Math.round(to * (l.stops.length - 1)));
    else act({ ...l, to }, page);
  }
  root.addEventListener('pointerdown', (e) => {
    const b = e.target.closest?.('button[data-i]'), i = b ? Number(b.dataset.i) : -1;
    if (drop || drag || e.button !== 0 || !can(i) || lines[i].slide === undefined || !e.target.closest('.bar')) return;
    go(i);
    drag = { i, pointer: e.pointerId };
    b.setPointerCapture(e.pointerId);
    slideTo(i, e);
    e.preventDefault();
  });
  addEventListener('pointermove', (e) => { if (drag?.pointer === e.pointerId) slideTo(drag.i, e); });
  addEventListener('pointerup', (e) => {
    if (drag?.pointer !== e.pointerId) return;
    slideTo(drag.i, e);
    drag = null;
    if (draft) commitDraft();
    tick();
  });
  const cancelDrag = () => { drag = null; cancelDraft(); };
  addEventListener('pointercancel', (e) => { if (drag?.pointer === e.pointerId) cancelDrag(); });
  addEventListener('blur', cancelDrag);
  addEventListener('resize', () => { if (drop) placeDrop(); else if (page) button(at)?.scrollIntoView({ block: 'nearest' }); });
  const back = () => { const i = lines.findIndex((l) => l.do === esc && !l.off); if (i >= 0) choose(i); };
  root.addEventListener('mousemove', (e) => {
    if (drop) {
      const option = e.target.closest?.('[data-choice]');
      if (option) markDrop(Number(option.dataset.choice));
      return;
    }
    const b = e.target.closest?.('button[data-i]');
    if (b && !drag) go(Number(b.dataset.i));
  });
  el.body.addEventListener('focusin', (e) => {
    if (e.target.matches('button[data-i]')) go(Number(e.target.dataset.i));
  });
  root.addEventListener('click', (e) => {
    if (drop) {
      const option = e.target.closest?.('[data-choice]');
      if (option) pick(Number(option.dataset.choice));
      else if (!el.choices.contains(e.target)) closeDrop();
      return;
    }
    const b = e.target.closest?.('button[data-i]');
    if (b) choose(Number(b.dataset.i));
  });
  let hiding = 0;
  return {
    get page() { return page; },
    get shown() { return page !== null; },
    get editing() { return Boolean(drop || draft); },
    /** Shows a page (its choice is where it was left). */
    show(to) {
      clearTimeout(hiding);
      closeDrop(false); drag = null; draft = null;
      const changed = page !== to, fresh = page === null;
      page = to; root.hidden = false;
      if (fresh) { void root.offsetWidth; }
      root.classList.remove('gone'); draw();
      if (changed) { el.body.scrollTop = 0; button(at)?.scrollIntoView({ block: 'nearest' }); }
    },
    /** What is written at its foot: how it is moved and chosen in, by what is in hand. */
    foot(html) { el.foot.innerHTML = html; },
    /** Draws the page again: what it says has changed. */
    draw,
    hide() {
      if (page === null) return;
      closeDrop(false); drag = null; draft = null; page = null;
      root.classList.add('gone'); hiding = setTimeout(() => { root.hidden = true; }, 700);
    },
    /** A key: true if the menu took it. */
    key(e) {
      if (page === null) return false;
      const c = e.code;
      const up = c === 'ArrowUp' || c === 'KeyW', down = c === 'ArrowDown' || c === 'KeyS';
      const confirm = c === 'Enter' || c === 'NumpadEnter' || c === 'Space';
      const cancel = c === 'Escape' || c === 'Backspace';
      if (drop) {
        const count = el.choices.children.length;
        if (up || down || c === 'Tab') {
          markDrop((drop.at + (up || e.shiftKey ? -1 : 1) + count) % count, true);
          hear('move');
        } else if (confirm && !e.repeat) pick(drop.at);
        else if (cancel && !e.repeat) { closeDrop(); hear('back'); }
        return true;
      }
      if (up || down) { if (!drag) step(up ? -1 : 1); }
      else if (confirm) { if (!e.repeat && !drag) choose(); }
      else if (cancel) { if (!e.repeat) { if (draft) cancelDrag(); else back(); } }
      else if (c === 'ArrowLeft' || c === 'KeyA') return drag ? true : slide(-1);
      else if (c === 'ArrowRight' || c === 'KeyD') return drag ? true : slide(1);
      else return false;
      return true;
    },
  };
}
