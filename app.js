(() => {
  'use strict';

  const resultEl        = document.getElementById('result');
  const exprEl          = document.getElementById('expression');
  const keypad          = document.getElementById('keypad');
  const historyList     = document.getElementById('historyList');
  const historyEmpty    = document.getElementById('historyEmpty');
  const collapseBtn     = document.getElementById('collapseBtn');
  const viewCalc        = document.getElementById('viewCalc');
  const viewConv        = document.getElementById('viewConv');
  const capsule         = document.getElementById('capsule');
  const capsuleIndicator= document.getElementById('capsuleIndicator');
  const capsuleBtns     = document.querySelectorAll('.capsule-btn');
  const historyClear    = document.getElementById('historyClear');
  const sheetOverlay    = document.getElementById('sheetOverlay');
  const sheetHistory    = document.getElementById('sheetHistory');
  const sheetSettings   = document.getElementById('sheetSettings');

  let current = '0';
  let prev = null;
  let op = null;
  let overwrite = false;
  let history = [];
  let sciMode = false;
  let isConv = false;
  const STORAGE_KEY = 'calc_history_v2';

  const vibrate = (ms = 10) => { if (navigator.vibrate) navigator.vibrate(ms); };

  const formatWithSpaces = (str) => {
    if (!str || str === 'Ошибка') return str;
    const neg = str.startsWith('-');
    const clean = neg ? str.slice(1) : str;
    const [intPart, decPart] = clean.split(',');
    const spaced = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    return (neg ? '-' : '') + spaced + (decPart !== undefined ? ',' + decPart : '');
  };

  const formatNumber = (num) => {
    if (!isFinite(num)) return 'Ошибка';
    if (num === 0) return '0';
    const abs = Math.abs(num);
    if (abs >= 1e12 || (abs < 1e-9 && abs > 0)) {
      return num.toExponential(6).replace(/\.?0+e/, 'e');
    }
    let str = parseFloat(num.toPrecision(12)).toString();
    if (str.length > 14) str = parseFloat(num.toPrecision(9)).toString();
    return formatWithSpaces(str.replace('.', ','));
  };

  const parseCurrent = () => parseFloat(current.replace(/\s/g, '').replace(',', '.')) || 0;

  const setResult = (text) => {
    resultEl.textContent = formatWithSpaces(text);
    const n = text.length;
    resultEl.classList.toggle('long', n > 10 && n <= 16);
    resultEl.classList.toggle('xlong', n > 16);
    resultEl.classList.remove('pop');
    void resultEl.offsetWidth;
    resultEl.classList.add('pop');
  };

  function updateDisplay() {
    exprEl.textContent = (prev !== null && op) ? `${formatNumber(prev)} ${op}` : '';
    setResult(current);
  }

  function inputNumber(n) {
    if (overwrite) { current = n; overwrite = false; }
    else {
      if (current === '0') current = n;
      else if (current.replace('-', '').replace(',', '').length < 20) current += n;
    }
    updateDisplay();
  }

  function inputDot() {
    if (overwrite) { current = '0,'; overwrite = false; }
    else if (!current.includes(',')) current += ',';
    updateDisplay();
  }

  function percent() {
    const val = parseCurrent();
    current = (prev !== null && op) ? formatNumber(prev * val / 100) : formatNumber(val / 100);
    current = current.replace('.', ',');
    updateDisplay();
  }

  function clearAll() {
    current = '0'; prev = null; op = null; overwrite = false;
    updateDisplay();
  }

  function backspace() {
    if (overwrite) { current = '0'; overwrite = false; }
    else {
      current = current.slice(0, -1);
      if (current === '' || current === '-') current = '0';
    }
    updateDisplay();
  }

  function applyOperator(nextOp) {
    const val = parseCurrent();
    if (prev !== null && op && !overwrite) {
      const res = calculate(prev, val, op);
      if (res === null) return;
      prev = res;
      current = formatNumber(res);
    } else {
      prev = val;
    }
    op = nextOp; overwrite = true;
    exprEl.textContent = `${formatNumber(prev)} ${op}`;
    setResult(current);
  }

  function calculate(a, b, operator) {
    switch (operator) {
      case '+': return a + b;
      case '−': return a - b;
      case '×': return a * b;
      case '÷': return b === 0 ? NaN : a / b;
      default: return b;
    }
  }

  function equals() {
    if (prev === null || op === null) return;
    const b = parseCurrent();
    const res = calculate(prev, b, op);
    if (isNaN(res) || !isFinite(res)) {
      exprEl.textContent = ''; current = 'Ошибка'; setResult(current);
      prev = null; op = null; overwrite = true; return;
    }
    const exprText = `${formatNumber(prev)} ${op} ${formatNumber(b)}`;
    current = formatNumber(res);
    exprEl.textContent = exprText + ' =';
    setResult(current);
    addHistory(exprText, current);
    prev = null; op = null; overwrite = true;
  }

  function loadHistory() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) history = JSON.parse(raw);
      if (!Array.isArray(history)) history = [];
    } catch { history = []; }
    renderHistory();
  }

  function saveHistory() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(history)); } catch {}
  }

  function addHistory(expression, result) {
    history.unshift({ expr: expression, res: result });
    if (history.length > 10) history = history.slice(0, 10);
    saveHistory();
    renderHistory();
  }

  function renderHistory() {
    historyList.innerHTML = '';
    if (history.length === 0) { historyEmpty.style.display = 'block'; return; }
    historyEmpty.style.display = 'none';
    history.forEach((item) => {
      const li = document.createElement('li');
      li.className = 'history-item';
      li.innerHTML = `<div class="history-expr">${item.expr} =</div>
                      <div class="history-res">${formatWithSpaces(item.res)}</div>`;
      li.addEventListener('click', () => {
        vibrate(12);
        current = item.res; prev = null; op = null; overwrite = true;
        updateDisplay(); closeSheets();
      });
      historyList.appendChild(li);
    });
  }

  let activeSheet = null;

  function openSheet(sheet) {
    activeSheet = sheet;
    sheet.classList.add('open');
    sheetOverlay.classList.add('open');
    document.body.classList.add('sheet-open');
    sheet.style.transform = '';
    if (!window.history.state || !window.history.state.sheet) {
      window.history.pushState({ sheet: true }, '');
    }
  }

  function closeSheets(fromPop = false) {
    if (!activeSheet) return;
    activeSheet.classList.remove('open');
    activeSheet.style.transform = '';
    activeSheet = null;
    sheetOverlay.classList.remove('open');
    document.body.classList.remove('sheet-open');
    if (!fromPop && window.history.state && window.history.state.sheet) {
      window.history.back();
    }
  }

  window.addEventListener('popstate', () => { if (activeSheet) closeSheets(true); });
  sheetOverlay.addEventListener('click', closeSheets);

  function initSheetDrag(sheet) {
    const handle = sheet.querySelector('.sheet-handle');
    let startY = 0, currentY = 0, dragging = false;

    handle.addEventListener('pointerdown', (e) => {
      dragging = true; startY = e.clientY; currentY = 0;
      sheet.classList.add('dragging');
      try { handle.setPointerCapture(e.pointerId); } catch {}
    });

    handle.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      currentY = Math.max(0, e.clientY - startY);
      sheet.style.transform = `translateY(${currentY}px)`;
    });

    function endDrag() {
      if (!dragging) return;
      dragging = false;
      sheet.classList.remove('dragging');
      if (currentY > 80) closeSheets();
      else sheet.style.transform = '';
    }

    handle.addEventListener('pointerup', endDrag);
    handle.addEventListener('pointercancel', endDrag);
  }

  initSheetDrag(sheetHistory);
  initSheetDrag(sheetSettings);

  /* ---------- Menu drop (flow) ---------- */
  const SET = { speed: 22, bounce: 0.8, neck: 1 };
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const mix = (a, b, t) => a + (b - a) * t;

  class Spring {
    x = 0; v = 0; to = 0;
    step(dt, speed, bounce) {
      this.v += (speed * speed * (this.to - this.x) - 2 * bounce * speed * this.v) * dt;
      this.x += this.v * dt;
    }
    still(near = 0.002) { return Math.abs(this.to - this.x) < near && Math.abs(this.v) < near * 20; }
    stop() { this.x = this.to; this.v = 0; }
  }

  function edge(x, y, g) {
    const a = Math.abs(x - g.x) - g.w / 2 + g.r;
    const b = Math.abs(y - g.y) - g.h / 2 + g.r;
    return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - g.r;
  }

  function both(x, y, drop, rest, neck) {
    const a = edge(x, y, drop), b = edge(x, y, rest);
    const near = Math.max(0, neck - Math.abs(a - b));
    return Math.min(a, b) - near * near / 4 / neck;
  }

  function between(t, sag, lift, A, B) {
    t = Math.max(t, 0);
    const q = Math.min(t, 1), R = Math.min(A.w, A.h) / 2;
    const down = B.y < A.y ? -1 : 1, less = 1 - 0.34 * q;
    const w = mix(0.85 * R, B.w, t), h = mix(0.85 * R, B.h, t);
    const y = mix(A.y, B.y, t), top = mix(A.y, B.y, 0.37 * q);
    const early = clamp(t / 0.05 / Math.max(1, SET.neck));
    const hang = Math.min(sag * Math.abs(B.y - A.y), Math.max(0, h / 2 - (y - top) * down));
    const endFade = clamp((t - 0.62) / 0.3);
    const neckFade = 1 - clamp((t - 0.45) / 0.45);
    const rest = {
      x: mix(A.x, B.x, 0.37 * q),
      y: top + lift * R * down,
      w: A.w * less * (1 - endFade),
      h: A.h * less * (1 - endFade),
      r: A.r * less * (1 - endFade)
    };
    return {
      drop: { x: mix(A.x, B.x, t), y: y + hang * down, w, h, r: Math.min(B.r + hang, w / 2, h / 2) },
      rest,
      neck: Math.max(0.001, SET.neck * R * 1.2 * early * neckFade),
    };
  }

  class Frost {
    add(flow) {
      this.flow = flow;
      flow.el.insertAdjacentHTML(
        'afterbegin',
        '<i class="cast"><svg><path class="shadow"/><path class="rim"/></svg></i><i class="pane"></i>'
      );
      this.cast = flow.el.children[0];
      this.pane = flow.el.children[1];
      this.shadow = this.cast.querySelector('.shadow');
      this.rim = this.cast.querySelector('.rim');
      this.draw();
    }
    draw() {
      const { drop, rest, neck } = this.flow.shape;
      const far = drop.w + drop.h + rest.w, points = [];
      for (let i = 0; i < 240; i++) {
        const a = i / 120 * Math.PI, c = Math.cos(a), s = Math.sin(a);
        let r = far;
        for (let j = 0; j < 40; j++) {
          const d = both(drop.x + c * r, drop.y + s * r, drop, rest, neck);
          r -= d;
          if (d < 0.02) break;
        }
        points.push((drop.x + c * r).toFixed(1) + ' ' + (drop.y + s * r).toFixed(1));
      }
      const d = `M${points.join('L')}Z`;
      const w = window.innerWidth, h = window.innerHeight;
      this.pane.style.clipPath = `path("${d}")`;
      this.cast.style.clipPath = `path(evenodd, "M0 0H${w}V${h}H0Z${d}")`;
      this.shadow.setAttribute('d', d);
      this.rim.setAttribute('d', d);
    }
  }

  class Flow {
    t = new Spring(); sag = new Spring(); lift = new Spring(); way = new Spring(); x = new Spring(); y = new Spring();
    constructor(el, paint) {
      this.el = el; this.paint = paint;
      this.key = el.querySelector('.key-menu');
      this.panel = el.querySelector('.panel');
      this.measure();
      paint.add(this);
      this.key.addEventListener('pointerdown', e => {
        if (!e.button && !this.open) this.turn(true);
      });
      el.addEventListener('keydown', e => this.keys(e));
      el.addEventListener('focusout', e => { if (e.relatedTarget && !el.contains(e.relatedTarget)) this.turn(false); });
    }
    get open() { return this.t.to === 1; }

    measure() {
      const box = e => {
        const r = e.getBoundingClientRect();
        return {
          x: r.left + r.width / 2,
          y: r.top + r.height / 2,
          w: r.width, h: r.height,
          r: Math.min(parseFloat(getComputedStyle(e).borderTopLeftRadius) || 0, r.width / 2, r.height / 2)
        };
      };
      this.A = box(this.key);
      this.B = box(this.panel);
      this.put();
    }

    turn(on) {
      if (this.open === on) return;
      this.el.classList.toggle('live', on || this.t.x > 0.02);
      this.t.to = this.way.to = on ? 1 : 0;
      this.el.classList.toggle('open', on);
      this.key.setAttribute('aria-expanded', on);
      if (!on && this.panel.contains(document.activeElement)) document.activeElement.blur();
      wake(this);
    }

    step(dt) {
      const { t, sag, lift } = this, on = this.open;
      t.step(dt, on ? SET.speed : SET.speed * 0.6, on ? SET.bounce : Math.min(1, SET.bounce + 0.03));
      this.way.step(dt, 42, 1);
      sag.to = on ? Math.max(0, 1.9 * t.v / SET.speed) : Math.max(0, -0.9 * t.v / SET.speed) * clamp(t.x) ** 1.6;
      sag.step(dt, on ? 45 : 76, 1);
      lift.to = on ? 0 : 1.6 * t.v / SET.speed;
      lift.step(dt, 26, 0.8);
      this.x.step(dt, 22, 0.7); this.y.step(dt, 22, 0.7);
    }

    rest() {
      if (![this.t, this.sag, this.lift, this.way].every(s => s.still()) || !this.x.still(0.05) || !this.y.still(0.05)) return false;
      for (const s of [this.t, this.sag, this.lift, this.way, this.x, this.y]) s.stop();
      if (!this.open) this.el.classList.remove('live');
      return true;
    }

    get shape() {
      const { t, A, B, x, y } = this;
      if (!t.x && !t.to) return { drop: A, rest: A, neck: 0.001 };
      const s = between(t.x, this.sag.x, this.lift.x, A, B), d = s.drop;
      s.drop = { ...d, x: d.x + x.x, y: d.y + y.x, w: d.w + Math.abs(x.x) * 0.5, h: d.h + Math.abs(y.x) * 0.5 };
      return s;
    }

    put() {
      const { drop, rest } = this.shape;
      const { A, B, key, panel } = this;
      const t = clamp(this.t.x), w = clamp(this.way.x);
      const set = (e, x, y, sx, sy, seen, blur) => {
        e.style.transform = Math.abs(x) + Math.abs(y) + Math.abs(sx - 1) + Math.abs(sy - 1) > 0.001
          ? `translate(${x}px, ${y}px) scale(${sx}, ${sy})` : '';
        e.style.opacity = seen;
        e.style.filter = blur > 0.3 ? `blur(${blur}px)` : '';
      };
      const come = clamp((t - 0.3) / 0.7);
      const leave = clamp((t - 0.77) / 0.2);
      set(panel, drop.x - B.x, drop.y - B.y, drop.w / B.w, drop.h / B.h, mix(leave, come, w), 10 * (1 - t));
      const k = mix(1 - 0.65 * t, 1, w);
      set(key, rest.x - A.x, rest.y - A.y, k, k, mix((1 - t) ** 0.6, 1 - clamp(t / 0.2), w), w * Math.min(6, 30 * t));
    }

    keys(e) {
      if (!this.open) return;
      const all = [...this.panel.querySelectorAll('button')];
      const at = all.indexOf(document.activeElement);
      const by = { ArrowDown: 1, ArrowUp: -1 }[e.key];
      if (e.key === 'Escape') { this.turn(false); this.key.focus(); }
      else if (by) { e.preventDefault(); all[(at + by + all.length) % all.length].focus(); }
    }
  }

  const busy = new Set();
  let then = 0;
  function wake(it) {
    if (!busy.size) { then = performance.now(); requestAnimationFrame(frame); }
    busy.add(it);
  }
  function frame(now) {
    const dt = clamp((now - then) / 1000, 0, 0.04);
    then = now;
    const paints = new Set();
    for (const it of [...busy]) {
      for (let i = 0; i < 10; i++) it.step(dt / 10);
      if (it.rest()) busy.delete(it);
      it.put?.(); paints.add(it.paint);
    }
    for (const p of paints) p?.draw();
    if (busy.size) requestAnimationFrame(frame);
  }

  const menuFrost = new Frost();
  const menuFlow = new Flow(document.getElementById('menuFlow'), menuFrost);

  menuFlow.panel.addEventListener('click', (e) => {
    const item = e.target.closest('button');
    if (!item) return;
    vibrate(10);
    menuFlow.turn(false);
    if (item.dataset.menu === 'history') openSheet(sheetHistory);
    else if (item.dataset.menu === 'settings') openSheet(sheetSettings);
  });

  document.addEventListener('pointerdown', (e) => {
    if (menuFlow.open && !menuFlow.el.contains(e.target)) menuFlow.turn(false);
  }, true);

  window.addEventListener('resize', () => {
    menuFlow.measure();
    menuFrost.draw();
  });

  historyClear.addEventListener('click', () => {
    vibrate(15); history = []; saveHistory(); renderHistory();
  });

  /* ---------- Capsule ---------- */
  let capsuleIndex = 0;
  const indSpring = { at: 0, to: 0, speed: 0 };
  const indSize = { at: 38, to: 38, speed: 0 };
  let indReady = false;

  function placeIndicator(index, animate = true) {
    const btn = capsuleBtns[index];
    if (!btn) return;
    const targetX = btn.offsetLeft - 4;
    if (animate) { indSpring.to = targetX; indSize.to = 38; }
    else {
      indSpring.at = targetX; indSpring.to = targetX; indSpring.speed = 0;
      indSize.at = 38; indSize.to = 38; indSize.speed = 0;
      capsuleIndicator.style.transform = `translateX(${targetX}px)`;
      capsuleIndicator.style.width = '38px';
      capsuleIndicator.style.height = '38px';
      capsuleIndicator.style.top = '4px';
    }
    capsuleBtns.forEach((b, i) => b.classList.toggle('active', i === index));
    isConv = index === 1;
    viewCalc.classList.toggle('active', !isConv);
    viewConv.classList.toggle('active', isConv);
    indReady = true;
  }

  function tickIndicator() {
    if (!indReady) { requestAnimationFrame(tickIndicator); return; }
    indSpring.speed += (indSpring.to - indSpring.at) * 0.045 - indSpring.speed * 0.2;
    indSpring.at += indSpring.speed;
    indSize.speed += (indSize.to - indSize.at) * 0.08 - indSize.speed * 0.25;
    indSize.at += indSize.speed;
    const size = indSize.at;
    const top = (46 - size) / 2;
    capsuleIndicator.style.transform = `translateX(${indSpring.at}px)`;
    capsuleIndicator.style.width = size + 'px';
    capsuleIndicator.style.height = size + 'px';
    capsuleIndicator.style.top = top + 'px';
    requestAnimationFrame(tickIndicator);
  }
  requestAnimationFrame(tickIndicator);

  capsuleBtns.forEach((btn, i) => {
    btn.addEventListener('click', () => { vibrate(10); capsuleIndex = i; placeIndicator(i); });
  });

  let dragStartX = 0, dragActive = false, dragMoved = false, dragStartLeft = 0;

  capsule.addEventListener('pointerdown', (e) => {
    dragActive = true; dragMoved = false; dragStartX = e.clientX;
    const btn = capsuleBtns[capsuleIndex];
    dragStartLeft = btn ? btn.offsetLeft - 4 : 0;
    indSize.to = 42;
    try { capsule.setPointerCapture(e.pointerId); } catch {}
  });

  capsule.addEventListener('pointermove', (e) => {
    if (!dragActive) return;
    const dx = e.clientX - dragStartX;
    if (Math.abs(dx) > 6) dragMoved = true;
    const firstBtn = capsuleBtns[0];
    const lastBtn = capsuleBtns[capsuleBtns.length - 1];
    const minX = firstBtn ? firstBtn.offsetLeft - 4 : 0;
    const maxX = lastBtn ? lastBtn.offsetLeft - 4 : 0;
    let x = dragStartLeft + dx;
    x = Math.max(minX, Math.min(maxX, x));
    indSpring.to = x;
  });

  function endCapsuleDrag(e) {
    if (!dragActive) return;
    dragActive = false; indSize.to = 38;
    if (dragMoved) {
      const rect = capsule.getBoundingClientRect();
      const center = rect.left + rect.width / 2;
      const newIndex = e.clientX < center ? 0 : 1;
      capsuleIndex = newIndex;
      placeIndicator(newIndex);
      vibrate(10);
    } else {
      placeIndicator(capsuleIndex);
    }
  }

  capsule.addEventListener('pointerup', endCapsuleDrag);
  capsule.addEventListener('pointercancel', endCapsuleDrag);

  collapseBtn.addEventListener('click', () => {
    vibrate(10);
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen?.().catch(() => {});
  });

  document.getElementById('convGrid').addEventListener('click', (e) => {
    const item = e.target.closest('.conv-item');
    if (!item) return;
    vibrate(10);
    console.log('Открыть раздел:', item.dataset.conv);
  });

  keypad.addEventListener('pointerdown', (e) => {
    const btn = e.target.closest('.key');
    if (!btn) return;
    const action = btn.dataset.action;
    vibrate(action === 'equals' ? 10 : 6);
  });

  keypad.addEventListener('click', (e) => {
    const btn = e.target.closest('.key');
    if (!btn) return;
    const action = btn.dataset.action;
    switch (action) {
      case 'num':       inputNumber(btn.dataset.num); break;
      case 'dot':       inputDot(); break;
      case 'clear':     clearAll(); break;
      case 'percent':   percent(); break;
      case 'backspace': backspace(); break;
      case 'op':        applyOperator(btn.dataset.op); break;
      case 'equals':    equals(); break;
      case 'sci':
        sciMode = !sciMode;
        document.body.classList.toggle('sci-mode', sciMode);
        break;
    }
  });

  window.addEventListener('keydown', (e) => {
    const k = e.key;
    if (/^[0-9]$/.test(k)) { vibrate(9); inputNumber(k); }
    else if (k === '.' || k === ',') { vibrate(9); inputDot(); }
    else if (k === '+') { vibrate(9); applyOperator('+'); }
    else if (k === '-') { vibrate(9); applyOperator('−'); }
    else if (k === '*') { vibrate(9); applyOperator('×'); }
    else if (k === '/') { e.preventDefault(); vibrate(9); applyOperator('÷'); }
    else if (k === 'Enter' || k === '=') { vibrate(14); equals(); }
    else if (k === 'Escape') {
      vibrate(9);
      if (activeSheet) closeSheets();
      else if (menuFlow.open) menuFlow.turn(false);
      else clearAll();
    }
    else if (k === 'Backspace') { vibrate(9); backspace(); }
    else if (k === '%') { vibrate(9); percent(); }
  });

  /* ---------- Liquid press effect ---------- */
  const spring = () => ({ at: 0, to: 0, speed: 0 });
  const springs = new Map();

  function getSprings(btn) {
    if (!springs.has(btn)) {
      springs.set(btn, { press: spring(), x: spring(), y: spring(), w: 0 });
    }
    return springs.get(btn);
  }

  function stepSpring(s) {
    s.speed += (s.to - s.at) * 0.035 - s.speed * 0.18;
    s.at += s.speed;
    if (Math.abs(s.speed) < 0.001 && Math.abs(s.to - s.at) < 0.001) {
      s.at = s.to; s.speed = 0;
    }
  }

  let activeBtn = null, activePointerId = null, startX = 0, startY = 0;
  const MAX_SHIFT = 10;

  function applyTransform(btn) {
    const sp = getSprings(btn);
    if (!sp.w) {
      const rect = btn.getBoundingClientRect();
      sp.w = rect.width || 68;
    }
    const w = sp.w;
    const grow = 1 + sp.press.at * 12 / w;
    const far = Math.abs(sp.x.at) - Math.abs(sp.y.at);
    const long = 1 + far * 1.2 / w;
    btn.style.transform = `translate(${sp.x.at}px, ${sp.y.at}px) scale(${grow * long}, ${grow / long})`;
    btn.style.setProperty('--light', (sp.press.at * 0.25).toFixed(3));
  }

  function tick() {
    springs.forEach((sp, btn) => {
      stepSpring(sp.press);
      stepSpring(sp.x);
      stepSpring(sp.y);
      applyTransform(btn);
    });
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);

  function pressStart(e) {
    const closest = e.target.closest('.key, .round-btn, .conv-item');
    if (!closest) return;
    const btn = closest.classList.contains('conv-item')
      ? closest.querySelector('.conv-icon')
      : closest;
    if (!btn) return;
    activeBtn = btn;
    activePointerId = e.pointerId;
    startX = e.clientX;
    startY = e.clientY;
    const sp = getSprings(btn);
    sp.w = 0; sp.press.to = 1;
    try { btn.setPointerCapture(e.pointerId); } catch {}
  }

  function pressMove(e) {
    if (!activeBtn || e.pointerId !== activePointerId) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    const sp = getSprings(activeBtn);
    sp.x.to = Math.tanh(dx / 80) * MAX_SHIFT;
    sp.y.to = Math.tanh(dy / 80) * MAX_SHIFT;
  }

  function pressEnd(e) {
    if (!activeBtn || (e && e.pointerId !== activePointerId)) return;
    const btn = activeBtn;
    const sp = getSprings(btn);
    sp.press.to = 0; sp.x.to = 0; sp.y.to = 0;
    activeBtn = null; activePointerId = null;
  }

  document.addEventListener('pointerdown', pressStart, { passive: true });
  document.addEventListener('pointermove', pressMove, { passive: true });
  document.addEventListener('pointerup', pressEnd, { passive: true });
  document.addEventListener('pointercancel', pressEnd, { passive: true });

  loadHistory();
  updateDisplay();
  placeIndicator(0, false);

  window.addEventListener('load', () => {
    menuFlow.measure();
    menuFrost.draw();
  });

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }
})();
