(() => {
  'use strict';

  /* ---------- DOM ---------- */
  const resultEl        = document.getElementById('result');
  const exprEl          = document.getElementById('expression');
  const keypad          = document.getElementById('keypad');
  const historyList     = document.getElementById('historyList');
  const historyEmpty    = document.getElementById('historyEmpty');
  const menuBtn         = document.getElementById('menuBtn');
  const collapseBtn     = document.getElementById('collapseBtn');
  const viewCalc        = document.getElementById('viewCalc');
  const viewConv        = document.getElementById('viewConv');
  const capsule         = document.getElementById('capsule');
  const capsuleIndicator= document.getElementById('capsuleIndicator');
  const capsuleBtns     = document.querySelectorAll('.capsule-btn');
  const dropMenu        = document.getElementById('dropMenu');
  const menuPill        = document.getElementById('menuPill');
  const historyClear    = document.getElementById('historyClear');
  const sheetOverlay    = document.getElementById('sheetOverlay');
  const sheetHistory    = document.getElementById('sheetHistory');
  const sheetSettings   = document.getElementById('sheetSettings');

  /* ---------- State ---------- */
  let current = '0';
  let prev = null;
  let op = null;
  let overwrite = false;
  let history = [];
  let sciMode = false;
  let isConv = false;
  const STORAGE_KEY = 'calc_history_v2';

  /* ---------- Vibration ---------- */
  const vibrate = (ms = 10) => {
    if (navigator.vibrate) navigator.vibrate(ms);
  };

  /* ---------- Helpers ---------- */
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
    const spaced = formatWithSpaces(text);
    resultEl.textContent = spaced;
    const n = text.length;
    resultEl.classList.toggle('long', n > 10 && n <= 16);
    resultEl.classList.toggle('xlong', n > 16);

    resultEl.classList.remove('pop');
    void resultEl.offsetWidth;
    resultEl.classList.add('pop');
  };

  /* ---------- Core logic ---------- */
  function updateDisplay() {
    exprEl.textContent = (prev !== null && op)
      ? `${formatNumber(prev)} ${op}`
      : '';
    setResult(current);
  }

  function inputNumber(n) {
    if (overwrite) {
      current = n;
      overwrite = false;
    } else {
      if (current === '0') current = n;
      else if (current.replace('-', '').replace(',', '').length < 20) {
        current += n;
      }
    }
    updateDisplay();
  }

  function inputDot() {
    if (overwrite) {
      current = '0,';
      overwrite = false;
    } else if (!current.includes(',')) {
      current += ',';
    }
    updateDisplay();
  }

  function percent() {
    const val = parseCurrent();
    if (prev !== null && op) {
      current = formatNumber(prev * val / 100);
    } else {
      current = formatNumber(val / 100);
    }
    current = current.replace('.', ',');
    updateDisplay();
  }

  function clearAll() {
    current = '0';
    prev = null;
    op = null;
    overwrite = false;
    updateDisplay();
  }

  function backspace() {
    if (overwrite) {
      current = '0';
      overwrite = false;
    } else {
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

    op = nextOp;
    overwrite = true;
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
      exprEl.textContent = '';
      current = 'Ошибка';
      setResult(current);
      prev = null;
      op = null;
      overwrite = true;
      return;
    }
    const exprText = `${formatNumber(prev)} ${op} ${formatNumber(b)}`;
    current = formatNumber(res);
    exprEl.textContent = exprText + ' =';
    setResult(current);
    addHistory(exprText, current);
    prev = null;
    op = null;
    overwrite = true;
  }

  /* ---------- History ---------- */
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
    if (history.length === 0) {
      historyEmpty.style.display = 'block';
      return;
    }
    historyEmpty.style.display = 'none';
    history.forEach((item) => {
      const li = document.createElement('li');
      li.className = 'history-item';
      li.innerHTML = `<div class="history-expr">${item.expr} =</div>
                      <div class="history-res">${formatWithSpaces(item.res)}</div>`;
      li.addEventListener('click', () => {
        vibrate(12);
        current = item.res;
        prev = null;
        op = null;
        overwrite = true;
        updateDisplay();
        closeSheets();
      });
      historyList.appendChild(li);
    });
  }

  /* ---------- Sheets ---------- */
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

  window.addEventListener('popstate', () => {
    if (activeSheet) closeSheets(true);
  });

  sheetOverlay.addEventListener('click', closeSheets);

  function initSheetDrag(sheet) {
    const handle = sheet.querySelector('.sheet-handle');
    let startY = 0;
    let currentY = 0;
    let dragging = false;

    handle.addEventListener('pointerdown', (e) => {
      dragging = true;
      startY = e.clientY;
      currentY = 0;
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
      if (currentY > 80) {
        closeSheets();
      } else {
        sheet.style.transform = '';
      }
    }

    handle.addEventListener('pointerup', endDrag);
    handle.addEventListener('pointercancel', endDrag);
  }

  initSheetDrag(sheetHistory);
  initSheetDrag(sheetSettings);

  /* ---------- Menu drop (spring + goo) ---------- */
  const menuSX = { at: 0.08, to: 0.08, speed: 0 };
  const menuSY = { at: 0.08, to: 0.08, speed: 0 };
  const menuOp = { at: 0, to: 0 };

  function openMenu() {
    menuPill.classList.add('open');
    menuSX.to = 1;
    menuSY.to = 1;
    menuOp.to = 1;
  }
  function closeMenu() {
    menuPill.classList.remove('open');
    menuSX.to = 0.08;
    menuSY.to = 0.08;
    menuOp.to = 0;
  }

  menuBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    vibrate(10);
    menuPill.classList.contains('open') ? closeMenu() : openMenu();
  });

  document.addEventListener('click', (e) => {
    if (!menuPill.classList.contains('open')) return;
    if (e.target.closest('#menuPill')) return;
    closeMenu();
  });

  dropMenu.addEventListener('click', (e) => {
    const item = e.target.closest('.drop-item');
    if (!item) return;
    vibrate(10);
    closeMenu();
    if (item.dataset.menu === 'history') openSheet(sheetHistory);
    else if (item.dataset.menu === 'settings') openSheet(sheetSettings);
  });

  historyClear.addEventListener('click', () => {
    vibrate(15);
    history = [];
    saveHistory();
    renderHistory();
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
    if (animate) {
      indSpring.to = targetX;
      indSize.to = 38;
    } else {
      indSpring.at = targetX;
      indSpring.to = targetX;
      indSpring.speed = 0;
      indSize.at = 38;
      indSize.to = 38;
      indSize.speed = 0;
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
    if (!indReady) {
      requestAnimationFrame(tickIndicator);
      return;
    }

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
    btn.addEventListener('click', () => {
      vibrate(10);
      capsuleIndex = i;
      placeIndicator(i);
    });
  });

  let dragStartX = 0;
  let dragActive = false;
  let dragMoved = false;
  let dragStartLeft = 0;

  capsule.addEventListener('pointerdown', (e) => {
    dragActive = true;
    dragMoved = false;
    dragStartX = e.clientX;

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
    const minX = (firstBtn ? firstBtn.offsetLeft - 4 : 0);
    const maxX = (lastBtn ? lastBtn.offsetLeft - 4 : 0);

    let x = dragStartLeft + dx;
    x = Math.max(minX, Math.min(maxX, x));

    indSpring.to = x;
  });

  function endCapsuleDrag(e) {
    if (!dragActive) return;
    dragActive = false;
    indSize.to = 38;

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

  /* ---------- Top buttons ---------- */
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

  /* ---------- Keypad ---------- */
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
      else if (menuPill.classList.contains('open')) closeMenu();
      else clearAll();
    }
    else if (k === 'Backspace') { vibrate(9); backspace(); }
    else if (k === '%') { vibrate(9); percent(); }
  });

  /* ---------- Liquid press effect (spring physics) ---------- */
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
      s.at = s.to;
      s.speed = 0;
    }
  }

  let activeBtn = null;
  let activePointerId = null;
  let startX = 0, startY = 0;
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

    btn.style.transform =
      `translate(${sp.x.at}px, ${sp.y.at}px) scale(${grow * long}, ${grow / long})`;
    btn.style.setProperty('--light', (sp.press.at * 0.25).toFixed(3));
  }

  function tick() {
    springs.forEach((sp, btn) => {
      stepSpring(sp.press);
      stepSpring(sp.x);
      stepSpring(sp.y);
      applyTransform(btn);
    });

    // Пружина выпадающего меню
    menuSX.speed += (menuSX.to - menuSX.at) * 0.16 - menuSX.speed * 0.45;
    menuSX.at += menuSX.speed;

    menuSY.speed += (menuSY.to - menuSY.at) * 0.14 - menuSY.speed * 0.42;
    menuSY.at += menuSY.speed;

    menuOp.at += (menuOp.to - menuOp.at) * 0.3;
    if (menuOp.to === 0 && menuOp.at < 0.005) menuOp.at = 0;

    menuPill.style.transform = `scale(${menuSX.at.toFixed(4)}, ${menuSY.at.toFixed(4)})`;
    menuPill.style.opacity = menuOp.at.toFixed(3);
    dropMenu.style.opacity = menuOp.at.toFixed(3);

    // Плавное появление текста
    const textFade = Math.max(0, Math.min(1, (menuOp.at - 0.4) / 0.6));
    dropMenu.querySelectorAll('.drop-item').forEach(el => {
      el.style.opacity = textFade.toFixed(3);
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
    sp.w = 0;
    sp.press.to = 1;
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
    sp.press.to = 0;
    sp.x.to = 0;
    sp.y.to = 0;
    activeBtn = null;
    activePointerId = null;
  }

  document.addEventListener('pointerdown', pressStart, { passive: true });
  document.addEventListener('pointermove', pressMove, { passive: true });
  document.addEventListener('pointerup', pressEnd, { passive: true });
  document.addEventListener('pointercancel', pressEnd, { passive: true });

  /* ---------- Init ---------- */
  loadHistory();
  updateDisplay();
  placeIndicator(0, false);

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }
})();
