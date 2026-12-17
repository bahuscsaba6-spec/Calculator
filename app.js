(() => {
  'use strict';

  /* ---------- DOM ---------- */
  const resultEl   = document.getElementById('result');
  const exprEl     = document.getElementById('expression');
  const keypad     = document.getElementById('keypad');
  const historyBtn = document.getElementById('historyBtn');
  const drawer     = document.getElementById('drawer');
  const overlay    = document.getElementById('drawerOverlay');
  const closeBtn   = document.getElementById('closeDrawer');
  const historyList= document.getElementById('historyList');
  const historyEmpty = document.getElementById('historyEmpty');
  const clearHistoryBtn = document.getElementById('clearHistory');

  /* ---------- State ---------- */
  let current = '0';      // текущее вводимое число (строка)
  let prev = null;        // предыдущий операнд (число)
  let op = null;          // оператор: + − × ÷
  let overwrite = false;  // следующая цифра заменит current
  let history = [];
  const STORAGE_KEY = 'calc_history_v1';

  /* ---------- Vibration helper ---------- */
  const vibrate = (ms = 10) => {
    if (navigator.vibrate) navigator.vibrate(ms);
  };

  /* ---------- Helpers ---------- */
  const formatNumber = (num) => {
    if (!isFinite(num)) return 'Ошибка';
    if (num === 0) return '0';
    const abs = Math.abs(num);
    if (abs >= 1e12 || (abs < 1e-9 && abs > 0)) {
      return num.toExponential(6).replace(/\.?0+e/, 'e');
    }
    // округление до 10 значащих
    let str = parseFloat(num.toPrecision(12)).toString();
    if (str.length > 14) str = parseFloat(num.toPrecision(9)).toString();
    return str.replace('.', ',');
  };

  const parseCurrent = () => parseFloat(current.replace(',', '.')) || 0;

  const setResult = (text) => {
    resultEl.textContent = text;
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
      else if (current.replace('-', '').replace(',', '').length < 12) {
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

  function toggleSign() {
    if (current === '0') return;
    current = current.startsWith('-') ? current.slice(1) : '-' + current;
    updateDisplay();
  }

  function percent() {
    const val = parseCurrent();
    // если есть оператор — процент от предыдущего
    if (prev !== null && op) {
      current = formatNumber(prev * val / 100).replace(',', '.');
      current = current.replace('.', ',');
    } else {
      current = formatNumber(val / 100);
    }
    // нормализация: убираем возможные артефакты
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
      // вычисляем промежуточный результат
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
    history.forEach((item, i) => {
      const li = document.createElement('li');
      li.className = 'history-item';
      li.innerHTML = `<div class="history-expr">${item.expr} =</div>
                      <div class="history-res">${item.res}</div>`;
      li.addEventListener('click', () => {
        vibrate(12);
        current = item.res;
        prev = null;
        op = null;
        overwrite = true;
        updateDisplay();
        closeDrawer();
      });
      historyList.appendChild(li);
    });
  }

  /* ---------- Drawer ---------- */
  function openDrawer() {
    drawer.classList.add('open');
    overlay.classList.add('open');
    drawer.setAttribute('aria-hidden', 'false');
    vibrate(10);
  }
  function closeDrawer() {
    drawer.classList.remove('open');
    overlay.classList.remove('open');
    drawer.setAttribute('aria-hidden', 'true');
  }

  /* ---------- Events ---------- */
  keypad.addEventListener('click', (e) => {
    const btn = e.target.closest('.key');
    if (!btn) return;

    const action = btn.dataset.action;
    vibrate(action === 'equals' ? 16 : 9);

    switch (action) {
      case 'num':     inputNumber(btn.dataset.num); break;
      case 'dot':     inputDot(); break;
      case 'clear':   clearAll(); break;
      case 'sign':    toggleSign(); break;
      case 'percent': percent(); break;
      case 'op':      applyOperator(btn.dataset.op); break;
      case 'equals':  equals(); break;
    }
  });

  // Backspace — длинное нажатие на AC или кнопка удаления по свайпу?
  // Добавим: двойной тап по результату = backspace для удобства
  resultEl.addEventListener('dblclick', () => { vibrate(10); backspace(); });

  // Клавиатура (desktop / bluetooth)
  window.addEventListener('keydown', (e) => {
    const k = e.key;
    if (/^[0-9]$/.test(k)) { vibrate(9); inputNumber(k); }
    else if (k === '.' || k === ',') { vibrate(9); inputDot(); }
    else if (k === '+') { vibrate(9); applyOperator('+'); }
    else if (k === '-') { vibrate(9); applyOperator('−'); }
    else if (k === '*') { vibrate(9); applyOperator('×'); }
    else if (k === '/') { e.preventDefault(); vibrate(9); applyOperator('÷'); }
    else if (k === 'Enter' || k === '=') { vibrate(14); equals(); }
    else if (k === 'Escape') { vibrate(9); clearAll(); }
    else if (k === 'Backspace') { vibrate(9); backspace(); }
    else if (k === '%') { vibrate(9); percent(); }
  });

  historyBtn.addEventListener('click', openDrawer);
  closeBtn.addEventListener('click', closeDrawer);
  overlay.addEventListener('click', closeDrawer);
  clearHistoryBtn.addEventListener('click', () => {
    vibrate(15);
    history = [];
    saveHistory();
    renderHistory();
  });

  // Свайп для открытия/закрытия шторки (жест от левого края)
  let touchStartX = 0, touchStartY = 0;
  document.addEventListener('touchstart', (e) => {
    touchStartX = e.touches[0].clientX;
    touchStartY = e.touches[0].clientY;
  }, { passive: true });

  document.addEventListener('touchend', (e) => {
    const dx = e.changedTouches[0].clientX - touchStartX;
    const dy = e.changedTouches[0].clientY - touchStartY;
    if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 60) {
      if (dx > 0 && touchStartX < 30) openDrawer();        // свайп от левого края
      if (dx < 0 && drawer.classList.contains('open')) closeDrawer();
    }
  }, { passive: true });

  /* ---------- Init ---------- */
  loadHistory();
  updateDisplay();

  // Регистрация Service Worker
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }
})();
