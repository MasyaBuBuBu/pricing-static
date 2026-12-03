// ===== Движок конструктора расчёта цены (js/constructor.js) =====
// Общий для constructorone.html (режим single) и constructorpac.html (режим batch).
const PricingConstructor = (() => {

  // ---------- Группы источников для шагов ----------
  const GROUPS = {
    mult: [
      { code: 'packaging',         name: 'Упаковка, К' },
      { code: 'nds',               name: 'НДС, К' },
      { code: 'logistics_internal',name: 'Логистика (внутр.), К' },
      { code: 'taxes',             name: 'Налоги, К' },
      { code: 'deductions',        name: 'Отчисления, К' },
      { code: 'office',            name: 'Офис.расх., К' },
      { code: 'target_profit',     name: 'Целевая прибыль, К' },
      { code: 'cross_doc',         name: 'Кросс_док, К' },
      { code: 'profit_markup',     name: 'Прибыль, К' },
      { code: 'custom_mult',       name: 'Произвольный, К' }
    ],
    div: [
      { code: 'nds',        name: 'НДС, К' },
      { code: 'custom_div', name: 'Произвольный, К' }
    ],
    rub: [
      { code: 'pallet',     name: 'Паллет, руб.' },
      { code: 'box',        name: 'Ящик, руб.' },
      { code: 'delivery',   name: 'Доставка, руб.' },
      { code: 'custom_rub', name: 'Произвольный, руб.' }
    ],
    pct: [
      { code: 'log_bonus',      name: 'Лог. бонус, %' },
      { code: 'factoring',      name: 'Факторинг, %' },
      { code: 'expo',           name: 'Экспо, %' },
      { code: 'bonus_purchase', name: 'Бонус закуп., %' },
      { code: 'transport',      name: 'Транспорт, %' },
      { code: 'custom_pct',     name: 'Произвольный, %' }
    ]
  };

  const OP_TYPES = [
    { code: 'mult',   name: '× умножить' },
    { code: 'div',    name: '÷ разделить' },
    { code: 'add',    name: '+ прибавить' },
    { code: 'sub',    name: '− вычесть' },
    { code: 'addPct', name: '+ % процент' },
    { code: 'subPct', name: '− % процент' },
    { code: 'take',   name: '= взять значение' }
  ];

  const OP_LABEL = { mult: '×', div: '÷', add: '+', sub: '−', addPct: '+%', subPct: '−%', take: '=' };

  function num(v) { const n = parseFloat(String(v).replace(',', '.')); return isNaN(n) ? 0 : n; }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g,
      m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }
  function fmt(v, d) {
    if (v === null || v === undefined || isNaN(v)) return '—';
    return (+v).toLocaleString('ru-RU', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 });
  }

  function coeffGroupFor(opType) {
    if (opType === 'mult') return 'mult';
    if (opType === 'div') return 'div';
    if (opType === 'add' || opType === 'sub') return 'rub';
    if (opType === 'addPct' || opType === 'subPct') return 'pct';
    return null;
  }
  function opTypeOptionsHtml(selected) {
    return OP_TYPES.map(o =>
      '<option value="' + o.code + '"' + (selected === o.code ? ' selected' : '') + '>' + o.name + '</option>'
    ).join('');
  }
  function coeffOptionsHtml(opType, selectedKey) {
    const g = coeffGroupFor(opType);
    if (!g) return '';
    return GROUPS[g].map(x =>
      '<option value="' + x.code + '"' + (selectedKey === x.code ? ' selected' : '') + '>' + x.name + '</option>'
    ).join('');
  }
  function coeffName(opType, opKey) {
    const g = coeffGroupFor(opType);
    if (!g) return '';
    return (GROUPS[g].find(x => x.code === opKey) || {}).name || opKey;
  }
  function coeffVal(opType, opKey) {
    const g = coeffGroupFor(opType);
    if (!g) return 0;
    const el = document.getElementById('val-' + g + '-' + opKey);
    return el ? num(el.value) : 0;
  }

  function applyOpNew(opType, start, v) {
    switch (opType) {
      case 'mult':   return start * v;
      case 'div':    return v === 0 ? start : start / v;
      case 'add':    return start + v;
      case 'sub':    return start - v;
      case 'addPct': return start * (1 + v / 100);
      case 'subPct': return start * (1 - v / 100);
      case 'take':   return start;
      default:       return start;
    }
  }
  function opTextNew(opType, v, name) {
    switch (opType) {
      case 'mult':   return '× ' + name + ' (' + fmt(v, 4) + ')';
      case 'div':    return '÷ ' + name + ' (' + fmt(v, 4) + ')';
      case 'add':    return '+ ' + name + ' (' + fmt(v, 2) + ')';
      case 'sub':    return '− ' + name + ' (' + fmt(v, 2) + ')';
      case 'addPct': return '+ ' + name + ' (' + fmt(v, 2) + ' %)';
      case 'subPct': return '− ' + name + ' (' + fmt(v, 2) + ' %)';
      case 'take':   return '= взять значение';
      default:       return '';
    }
  }

  // Значения коэффициентов по умолчанию: из общих настроек (localStorage) + конструкторские
  function defaultValues() {
    const c = (window.PricingCommon ? PricingCommon.getCoeffs() : {});
    const boxSum = num(c.box_120) + num(c.box_140) + num(c.box_155) + num(c.box_180);
    const v = {};
    GROUPS.mult.forEach(g => v[g.code] =
      { packaging: num(c.packaging) || 1.05, nds: num(c.nds) || 1.22, logistics_internal: num(c.logistics_internal) || 1.015,
        taxes: num(c.taxes) || 1.39, deductions: num(c.deductions) || 1.3, office: num(c.office) || 1.2,
        target_profit: num(c.profit) || 1.05, cross_doc: 1, profit_markup: num(c.profit_markup) || 2.5,
        custom_mult: 1 }[g.code]);
    GROUPS.div.forEach(g => v[g.code] = { nds: num(c.nds) || 1.22, custom_div: 1 }[g.code]);
    GROUPS.rub.forEach(g => v[g.code] = { pallet: 0, box: boxSum, delivery: num(c.delivery) || 0, custom_rub: 0 }[g.code]);
    GROUPS.pct.forEach(g => v[g.code] = 0);
    return v;
  }
  function valuesMap() {
    const d = defaultValues(); const m = {};
    Object.keys(GROUPS).forEach(g => GROUPS[g].forEach(x => m[g + ':' + x.code] = d[x.code]));
    return m;
  }

  // ---------- Отрисовка групп коэффициентов/наценок ----------
  function renderGroups(state, boxId) {
    const box = document.getElementById(boxId);
    if (!box) return; // защита, если блока нет на странице
    const titles = { mult: 'Умножить на коэффициент', div: 'Разделить на коэффициент',
                     rub: 'Наценка в руб.', pct: 'Наценка в %' };
    box.innerHTML = Object.keys(GROUPS).map(g =>
      '<h4>' + titles[g] + (g === 'rub' || g === 'pct' ? ' <small style="font-weight:400;color:#718096;">— чтобы сумма или процент вычитались, впишите значение со знаком минус</small>' : '') + '</h4>' +
      '<div class="coef-grid">' + GROUPS[g].map(x =>
        '<label>' + x.name +
        ' <input type="number" step="any" id="val-' + g + '-' + x.code + '" value="' + (state.values[g + ':' + x.code] ?? '') + '"></label>').join('') + '</div>').join('');
  }
  function syncValues(state) {
    Object.keys(GROUPS).forEach(g => GROUPS[g].forEach(x => {
      const el = document.getElementById('val-' + g + '-' + x.code);
      if (el) state.values[g + ':' + x.code] = el.value;
    }));
  }

  // Перевод старого формата шага в новый
  function migrateStep(s) {
    if (s && s.opType) return s;
    const oldOp = (s && s.op) || 'mult';
    const oldVal = (s && s.val) || '';
    let opType = 'mult', val = oldVal;
    if (oldOp === 'mult') opType = 'mult';
    else if (oldOp === 'div') opType = 'div';
    else if (oldOp === 'rub') {
      opType = num(oldVal) < 0 ? 'sub' : 'add';
      if (num(oldVal) < 0) val = String(Math.abs(num(oldVal)));
    } else if (oldOp === 'pct') {
      opType = num(oldVal) < 0 ? 'subPct' : 'addPct';
      if (num(oldVal) < 0) val = String(Math.abs(num(oldVal)));
    }
    return Object.assign({}, s, { opType: opType, opKey: (s && s.opKey) || '', val: val });
  }

  // ---------- Режим single (Индивидуальный) ----------
  function initSingle() {
    const state = { inputs: { ps:'', rt:'', price:'', ndsK:'1.22', ms:'', so:'', bc:'' },
                    steps: [], saved: {}, history: [], final: null, values: valuesMap() };

    const srcOptions = () => {
      let h = '<option value="">— продолжить предыдущий результат —</option>' +
              '<option value="ms">МС, руб.</option><option value="so">СО, руб.</option>' +
              '<option value="bc">БЦ, руб.</option><option value="prev">Предыдущий результат</option>';
      Object.keys(state.saved).forEach(n => h += '<option value="saved:' + esc(n) + '">Сохранённое: ' + esc(n) + '</option>');
      return h;
    };

    function renderSteps() {
      const box = document.getElementById('stepsBox');
      box.innerHTML = '';
      state.steps.forEach((s, i) => {
        const row = document.createElement('div');
        row.className = 'step-row' + (s.enabled ? '' : ' step-off');
        const showCoeff = s.opType !== 'take';
        const coeffHtml = showCoeff
          ? '<select data-act="opKey">' + coeffOptionsHtml(s.opType || 'mult', s.opKey) + '</select>' +
            '<label>Значение: <input type="number" step="any" data-act="val" value="' + (s.val ?? '') + '"></label>'
          : '';
        row.innerHTML =
          '<input type="checkbox" data-act="toggle" ' + (s.enabled ? 'checked' : '') + ' title="Включить шаг в расчёт">' +
          '<span class="step-num">' + (i + 1) + '.</span>' +
          '<button type="button" class="mini" data-act="up" title="Выше">↑</button>' +
          '<button type="button" class="mini" data-act="down" title="Ниже">↓</button>' +
          '<button type="button" class="mini" data-act="del" title="Удалить">✕</button>' +
          '<label>Взять значение: <select data-act="take">' + srcOptions() + '</select></label>' +
          '<select data-act="opType">' + opTypeOptionsHtml(s.opType || 'mult') + '</select>' +
          coeffHtml +
          '<label class="save-flag"><input type="checkbox" data-act="saveto" ' + (s.save ? 'checked' : '') + '> сохранить как</label>' +
          '<input type="text" class="input-new" data-act="saveName" placeholder="название" value="' + esc(s.save || '') + '">';
        row.querySelector('[data-act="take"]').value = s.takeFrom || '';
        box.appendChild(row);
      });
    }

    function bindStepChanges() {
      const box = document.getElementById('stepsBox');
      box.addEventListener('change', e => {
        const row = e.target.closest('.step-row'); if (!row) return;
        const i = Array.from(box.children).indexOf(row), s = state.steps[i], a = e.target.dataset.act;
        if (a === 'toggle') s.enabled = e.target.checked;
        if (a === 'take')   s.takeFrom = e.target.value;
        if (a === 'opType') {
          s.opType = e.target.value;
          const cg = coeffGroupFor(s.opType);
          s.opKey = cg && GROUPS[cg].length ? GROUPS[cg][0].code : '';
          renderSteps(); return;
        }
        if (a === 'opKey')  s.opKey = e.target.value;
        if (a === 'val')    s.val = e.target.value;
        if (a === 'saveto') { if (e.target.checked && !s.save) s.save = 'Промежуточное ' + (i + 1); renderSteps(); }
        if (a === 'saveName') s.save = e.target.value;
      });
      box.addEventListener('click', e => {
        const btn = e.target.closest('button'); if (!btn) return;
        const row = btn.closest('.step-row'); if (!row) return;
        const i = Array.from(box.children).indexOf(row), a = btn.dataset.act;
        if (a === 'del') state.steps.splice(i, 1);
        if (a === 'up' && i > 0) [state.steps[i - 1], state.steps[i]] = [state.steps[i], state.steps[i - 1]];
        if (a === 'down' && i < state.steps.length - 1) [state.steps[i + 1], state.steps[i]] = [state.steps[i], state.steps[i + 1]];
        renderSteps();
      });
    }

    function srcValue(key) {
      if (key === 'ms') return num(document.getElementById('in-ms').value);
      if (key === 'so') return num(document.getElementById('in-so').value);
      if (key === 'bc') return num(document.getElementById('in-bc').value);
      if (key && key.startsWith('saved:')) return state.saved[key.slice(6)] ?? 0;
      return NaN;
    }
    function takeLabel(key) {
      if (key === 'ms') return 'МС';
      if (key === 'so') return 'СО';
      if (key === 'bc') return 'БЦ';
      if (key && key.startsWith('saved:')) return key.slice(6);
      return 'пред. результат';
    }

    // Кнопка «Записать МС»
    document.getElementById('btnWriteMs').addEventListener('click', () => {
      const ps = num(document.getElementById('in-ps').value),
            rt = num(document.getElementById('in-rt').value),
            price = num(document.getElementById('in-price').value);
      let kNds = num(document.getElementById('in-nds').value); if (kNds === 0) kNds = 1;
      const ms = (ps + rt * price) / kNds;
      document.getElementById('in-ms').value = ms.toFixed(4).replace('.', ',');
      state.history.push({ n: state.history.length + 1, step: 'Запись МС',
        action: 'МС = (ПС + РТ × Цена м.пог.) / НДС', value: fmt(ms, 2), result: fmt(ms, 2) });
      renderHistory();
    });

    document.getElementById('btnAddStep').addEventListener('click', () => {
      state.steps.push({ enabled: true, takeFrom: state.steps.length ? '' : 'ms',
        opType: 'mult', opKey: 'packaging', val: '', save: '' });
      renderSteps();
    });
    document.getElementById('btnAddSaved').addEventListener('click', () => {
      state.steps.push({ enabled: true, takeFrom: 'prev',
        opType: 'take', opKey: '', val: '', save: 'Промежуточное ' + (state.steps.length + 1) });
      renderSteps();
    });

    // Расчёт
    document.getElementById('btnCalc').addEventListener('click', () => {
      let cur = null;
      let seq = 0;
      try {
        for (const s of state.steps) {
          if (!s.enabled) continue;
          seq++;
          let start;
          if (s.takeFrom && s.takeFrom !== 'prev') start = srcValue(s.takeFrom);
          else if (cur !== null) start = cur;
          else throw new Error('Шаг ' + seq + ': выберите «Взять значение» (МС, СО, БЦ или сохранённое)');
          const v = (s.opType === 'take') ? 0
            : (s.val === '' || s.val === undefined ? coeffVal(s.opType, s.opKey) : num(s.val));
          const res = applyOpNew(s.opType, start, v);
          cur = res;
          state.history.push({
            n: state.history.length + 1,
            step: s.save ? s.save : 'Шаг ' + (state.history.length + 1),
            action: (s.opType === 'take' ? '= взять значение' : opTextNew(s.opType, v, coeffName(s.opType, s.opKey))) + ' ← из: ' + takeLabel(s.takeFrom),
            value: s.opType === 'take' ? '—' : fmt(v, 4),
            result: fmt(res, 2)
          });
          if (s.save && s.save.trim()) state.saved[s.save.trim()] = res;
        }
      } catch (err) { return alert(err.message); }
      if (cur === null) return alert('Добавьте хотя бы один включённый шаг');
      state.final = cur;
      renderHistory(); renderSaved();
      document.getElementById('finalBox').innerHTML =
        '<b>Итог: ' + fmt(cur, 2) + ' руб.</b>';
      document.getElementById('resultSection').style.display = 'block';
    });

    function renderHistory() {
      const tb = document.querySelector('#historyTable tbody');
      tb.innerHTML = state.history.map(h =>
        '<tr><td>' + h.n + '</td><td>' + esc(h.step) + '</td><td>' + esc(h.action) +
        '</td><td>' + esc(h.value) + '</td><td><b>' + esc(h.result) + '</b></td></tr>').join('');
      const hs = document.getElementById('historySection');
      if (hs) hs.style.display = state.history.length ? 'block' : 'none';
    }
    function renderSaved() {
      const box = document.getElementById('savedList');
      const keys = Object.keys(state.saved);
      box.innerHTML = keys.length
        ? keys.map(k => '<li><b>' + esc(k) + ':</b> ' + fmt(state.saved[k], 2) + '</li>').join('')
        : '<li style="color:#718096;">Пока нет сохранённых значений</li>';
      const sel = document.getElementById('ratioSelect');
      sel.innerHTML = '<option value="">— выберите —</option>' +
        keys.map(k => '<option value="' + esc(k) + '">' + esc(k) + '</option>').join('');
    }
    document.getElementById('ratioSelect').addEventListener('change', e => {
      const k = e.target.value, box = document.getElementById('ratioBox');
      if (!k || state.final === null) { box.innerHTML = ''; return; }
      const base = state.saved[k];
      box.innerHTML = base ? 'Итог ' + fmt(state.final, 2) + ' / ' + esc(k) + ' ' + fmt(base, 2) +
        ' = <b>' + fmt(base ? state.final / base : 0, 4) + '</b>' : '';
    });

    // Экспорт / импорт JSON / обновление
    document.getElementById('btnExportJson').addEventListener('click', () => {
      readInputs();
      syncValues(state);
      const payload = { format: 'pricing-constructor', version: 1, mode: 'single',
        pageTitle: document.title, savedAt: new Date().toISOString(),
        inputs: state.inputs, values: state.values, steps: state.steps, saved: state.saved,
        history: state.history, final: state.final };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'constructor-' + new Date().toISOString().slice(0, 10) + '.json';
      a.click(); URL.revokeObjectURL(a.href);
    });
    document.getElementById('importJson').addEventListener('change', e => {
      const file = e.target.files[0]; if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const p = JSON.parse(reader.result);
          if (p.format !== 'pricing-constructor') return alert('Это не файл конструктора расчёта цены.');
          const steps = (p.steps || []).map(migrateStep);
          Object.assign(state, { inputs: p.inputs || state.inputs, values: Object.assign(valuesMap(), p.values || {}),
            steps: steps, saved: p.saved || {}, history: p.history || [], final: p.final ?? null });
          writeInputs(); renderGroups(state, 'groupsBox'); renderSteps(); renderHistory(); renderSaved();
          if (state.final !== null) {
            document.getElementById('finalBox').innerHTML = '<b>Итог: ' + fmt(state.final, 2) + ' руб.</b>';
            document.getElementById('resultSection').style.display = 'block';
          }
        } catch (err) { alert('Не удалось прочитать файл.'); }
        e.target.value = '';
      };
      reader.readAsText(file);
    });
    document.getElementById('btnRefresh').addEventListener('click', () => {
      state.history = []; state.saved = {}; state.final = null;
      renderHistory(); renderSaved();
      document.getElementById('finalBox').innerHTML = '';
      document.getElementById('resultSection').style.display = 'none';
    });

    function readInputs() {
      ['ps', 'rt', 'price', 'nds', 'ms', 'so', 'bc'].forEach(k => {
        const el = document.getElementById('in-' + k);
        if (el) state.inputs[k] = el.value;
      });
    }
    function writeInputs() {
      Object.keys(state.inputs).forEach(k => {
        const el = document.getElementById('in-' + k); if (el) el.value = state.inputs[k];
      });
    }
    window.addEventListener('beforeunload', () => { readInputs(); syncValues(state); });

    renderGroups(state, 'groupsBox');
    renderSteps(); renderSaved();
    bindStepChanges();
    document.getElementById('btnPrint').addEventListener('click', () => window.print());
  }

  // ---------- Режим batch (Пакетный) ----------
  function initBatch() {
    const state = { rows: [], fileName: '', catMode: false, steps: [], results: null, savedCols: [], values: valuesMap() };

    // Исходные данные (по умолчанию / ручной режим)
    const inputs = {};
    ['ps', 'rt', 'price', 'nds', 'ms', 'so', 'bc'].forEach(k => inputs[k] = document.getElementById('in-' + k));

    // Кнопка «Записать МС (по формуле)» — для ручного режима
    document.getElementById('btnWriteMs').addEventListener('click', () => {
      const ps = num(inputs.ps.value), rt = num(inputs.rt.value), price = num(inputs.price.value);
      let kNds = num(inputs.nds.value); if (kNds === 0) kNds = 1;
      inputs.ms.value = ((ps + rt * price) / kNds).toFixed(4).replace('.', ',');
    });

    // Категории ткани
    function renderCats() {
      const prices = PricingCommon ? PricingCommon.getPrices() : [300,400,550,760,1100,1600];
      const tb = document.querySelector('#catTable tbody');
      tb.innerHTML = prices.map((p, i) =>
        '<tr><td>Категория ' + i + '</td><td><input type="number" step="0.01" class="input-new" data-cat="' + i + '" value="' + p + '"></td></tr>').join('');
    }
    document.getElementById('btnSaveCats').addEventListener('click', () => {
      const arr = [];
      document.querySelectorAll('#catTable [data-cat]').forEach(inp => arr.push(num(inp.value)));
      arr.forEach((v, i) => PricingCommon.savePrice(i, v));
      renderCats(); alert('Цены категорий сохранены (общие для всех страниц)');
    });
    renderCats();

    // Загрузка файла
    const drop = document.getElementById('dropZone'), fileInput = document.getElementById('fileInput');
    document.getElementById('btnUpload').addEventListener('click', () => fileInput.click());
    function readFile(file) {
      const reader = new FileReader();
      reader.onload = e => {
        try {
          const wb = XLSX.read(new Uint8Array(e.target.result), { type: 'array', codepage: 65001 });
          const ws = wb.Sheets[wb.SheetNames[0]];
          const grid = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '' });
          let hIdx = -1;
          for (let i = 0; i < Math.min(grid.length, 20); i++)
            if (grid[i].some(c => /номенклатур|код/i.test(String(c)))) { hIdx = i; break; }
          if (hIdx < 0) return alert('Не найдена строка заголовков со столбцом «Номенклатура»');
          const head = grid[hIdx].map(String); const idx = {};
          head.forEach((h, j) => {
            if (idx.nom === undefined && /номенклатур|код/i.test(h)) idx.nom = j;
            else if (idx.variant === undefined && /вариант/i.test(h)) idx.variant = j;
            else if (idx.ps === undefined && /планов|\bпс\b/i.test(h)) idx.ps = j;
            else if (idx.so === undefined && /сдельн|\bсо\b/i.test(h)) idx.so = j;
            else if (idx.rt === undefined && /расход ткани|\bрт\b/i.test(h)) idx.rt = j;
            else if (idx.price === undefined && /цена м\.?пог/i.test(h)) idx.price = j;
            else if (idx.ms === undefined && /\bмс\b/i.test(h)) idx.ms = j;
            else if (idx.fs === undefined && /\bфс\b/i.test(h)) idx.fs = j;
            else if (idx.bc === undefined && /\bбц\b/i.test(h)) idx.bc = j;
          });
          if (idx.ps === undefined || idx.so === undefined || idx.rt === undefined)
            return alert('Не найдены столбцы ПС / СО / РТ. Проверьте заголовки файла.');
          const rows = [];
          for (let i = hIdx + 1; i < grid.length; i++) {
            const g = grid[i];
            const nom = idx.nom !== undefined ? String(g[idx.nom] || '').trim() : '';
            if (!nom) continue;
            rows.push({ nomenclature: nom,
              variant: idx.variant !== undefined ? String(g[idx.variant] || '').trim() : '',
              planCost: num(g[idx.ps]), pieceCost: num(g[idx.so]), fabricMeters: num(g[idx.rt]),
              pricePerMeter: idx.price !== undefined ? num(g[idx.price]) : NaN,
              ms: idx.ms !== undefined ? num(g[idx.ms]) : NaN,
              fs: idx.fs !== undefined ? num(g[idx.fs]) : NaN,
              bc: idx.bc !== undefined ? num(g[idx.bc]) : NaN });
          }
          if (!rows.length) return alert('В файле не найдено ни одной строки данных');
          state.rows = rows; state.fileName = file.name;
          document.getElementById('fileInfo').innerHTML =
            '✅ Загружено успешно: <b>' + rows.length + '</b> строк (' + esc(file.name) + ')';
        } catch (err) { alert('Ошибка чтения файла: ' + err.message); }
      };
      reader.readAsArrayBuffer(file);
    }
    fileInput.addEventListener('change', e => { if (e.target.files[0]) readFile(e.target.files[0]); });
    ['dragover', 'dragenter'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('drag'); }));
    ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('drag'); }));
    drop.addEventListener('drop', e => { if (e.dataTransfer.files[0]) readFile(e.dataTransfer.files[0]); });

    // Шаги: та же структура, что в одиночном режиме
    function srcOptions() {
      let h = '<option value="">— продолжить предыдущий результат —</option>' +
              '<option value="ms">МС (строки)</option><option value="so">СО (строки)</option>' +
              '<option value="bc">БЦ (строки)</option><option value="fs">ФС (строки)</option>' +
              '<option value="prev">Предыдущий результат</option>';
      state.savedCols.forEach(n => h += '<option value="saved:' + esc(n) + '">Промежуточное: ' + esc(n) + '</option>');
      return h;
    }
    function renderSteps() {
      const box = document.getElementById('stepsBox');
      box.innerHTML = '';
      state.steps.forEach((s, i) => {
        const row = document.createElement('div');
        row.className = 'step-row' + (s.enabled ? '' : ' step-off');
        const showCoeff = s.opType !== 'take';
        const coeffHtml = showCoeff
          ? '<select data-act="opKey">' + coeffOptionsHtml(s.opType || 'mult', s.opKey) + '</select>' +
            '<label>Значение: <input type="number" step="any" data-act="val" value="' + (s.val ?? '') + '"></label>'
          : '';
        row.innerHTML =
          '<input type="checkbox" data-act="toggle" ' + (s.enabled ? 'checked' : '') + '>' +
          '<span class="step-num">' + (i + 1) + '.</span>' +
          '<button type="button" class="mini" data-act="up">↑</button>' +
          '<button type="button" class="mini" data-act="down">↓</button>' +
          '<button type="button" class="mini" data-act="del">✕</button>' +
          '<label>Взять значение: <select data-act="take">' + srcOptions() + '</select></label>' +
          '<select data-act="opType">' + opTypeOptionsHtml(s.opType || 'mult') + '</select>' +
          coeffHtml +
          '<label class="save-flag"><input type="checkbox" data-act="saveto" ' + (s.save ? 'checked' : '') + '> в промежуточные</label>' +
          '<input type="text" class="input-new" data-act="saveName" placeholder="название" value="' + esc(s.save || '') + '">';
        row.querySelector('[data-act="take"]').value = s.takeFrom || '';
        box.appendChild(row);
      });
    }
    document.getElementById('stepsBox').addEventListener('change', e => {
      const row = e.target.closest('.step-row'); if (!row) return;
      const i = Array.from(document.getElementById('stepsBox').children).indexOf(row);
      const s = state.steps[i], a = e.target.dataset.act;
      if (a === 'toggle') s.enabled = e.target.checked;
      if (a === 'take')   s.takeFrom = e.target.value;
      if (a === 'opType') {
        s.opType = e.target.value;
        const cg = coeffGroupFor(s.opType);
        s.opKey = cg && GROUPS[cg].length ? GROUPS[cg][0].code : '';
        renderSteps(); return;
      }
      if (a === 'opKey')  s.opKey = e.target.value;
      if (a === 'val')    s.val = e.target.value;
      if (a === 'saveto') { if (e.target.checked && !s.save) s.save = 'Промежуточное ' + (i + 1); renderSteps(); }
      if (a === 'saveName') s.save = e.target.value;
    });
    document.getElementById('stepsBox').addEventListener('click', e => {
      const btn = e.target.closest('button'); if (!btn) return;
      const box = document.getElementById('stepsBox'), row = btn.closest('.step-row');
      const i = Array.from(box.children).indexOf(row), a = btn.dataset.act;
      if (a === 'del') state.steps.splice(i, 1);
      if (a === 'up' && i > 0) [state.steps[i - 1], state.steps[i]] = [state.steps[i], state.steps[i - 1]];
      if (a === 'down' && i < state.steps.length - 1) [state.steps[i + 1], state.steps[i]] = [state.steps[i], state.steps[i + 1]];
      renderSteps();
    });
    document.getElementById('btnAddStep').addEventListener('click', () => {
      state.steps.push({ enabled: true, takeFrom: state.steps.length ? '' : 'ms',
        opType: 'mult', opKey: 'packaging', val: '', save: '' });
      renderSteps();
    });
    document.getElementById('btnAddSaved').addEventListener('click', () => {
      state.steps.push({ enabled: true, takeFrom: 'prev',
        opType: 'take', opKey: '', val: '', save: 'Промежуточное ' + (state.steps.length + 1) });
      renderSteps();
    });
    document.getElementById('catMode').addEventListener('change', e => { state.catMode = e.target.checked; });

    function rowMs(r) {
      let price = isNaN(r.pricePerMeter) ? num(inputs.price.value) : r.pricePerMeter;
      const ps = num(r.planCost), rt = num(r.fabricMeters);
      let kNds = num(inputs.nds.value); if (kNds === 0) kNds = 1;
      if (isNaN(r.ms) || r.ms === 0) return (ps + rt * price) / kNds;
      return r.ms;
    }
    function rowSrc(r, key) {
      if (key === 'ms') return rowMs(r);
      if (key === 'so') return num(r.pieceCost);
      if (key === 'bc') return num(r.bc);
      if (key === 'fs') return num(r.fs);
      if (key && key.startsWith('saved:')) return r.saved ? (r.saved[key.slice(6)] ?? 0) : 0;
      return NaN;
    }

    // Расчёт
    document.getElementById('btnCalc').addEventListener('click', () => {
      if (!state.rows.length) return alert('Сначала загрузите файл (пакет)');
      syncValues(state);
      const cats = state.catMode ? [0,1,2,3,4,5] : [null];
      const results = [];
      state.rows.forEach(r => {
        cats.forEach(cat => {
          const row = Object.assign({}, r, { saved: {}, hist: [] });
          if (cat !== null) row.catLabel = 'Категория ' + cat;
          let cur = null;
          let seq = 0;
          for (const s of state.steps) {
            if (!s.enabled) continue;
            seq++;
            let start;
            if (s.takeFrom && s.takeFrom !== 'prev') start = rowSrc(row, s.takeFrom);
            else if (cur !== null) start = cur;
            else start = rowMs(row);
            const v = (s.opType === 'take') ? 0
              : (s.val === '' || s.val === undefined ? coeffVal(s.opType, s.opKey) : num(s.val));
            const res = applyOpNew(s.opType, start, v);
            cur = res;
            row.hist.push({
              n: row.hist.length + 1,
              srcA: (s.takeFrom && s.takeFrom !== 'prev') ?
                (s.takeFrom.startsWith('saved:') ? s.takeFrom.slice(6) : s.takeFrom.toUpperCase()) : 'пред.',
              op: OP_LABEL[s.opType] || '',
              srcB: s.opType === 'take' ? '' : coeffName(s.opType, s.opKey),
              val: v, res: res
            });
            if (s.save && s.save.trim()) {
              row.saved[s.save.trim()] = res;
              if (!state.savedCols.includes(s.save.trim())) state.savedCols.push(s.save.trim());
            }
          }
          if (seq === 0) return;
          row.final = cur;
          results.push(row);
        });
      });
      if (!results.length) return alert('Нет включённых шагов расчёта');
      state.results = results;
      renderResults();
      renderRowSelect();
    });

    function renderResults() {
      const tb = document.querySelector('#resultTable thead tr');
      let head = '<th class="cell-txt">Номенклатура</th><th class="cell-txt">Вариант исполнения</th>';
      if (state.catMode) head += '<th class="cell-txt">Категория</th>';
      head += '<th class="cell-num">МС</th>';
      state.savedCols.forEach(n => head += '<th class="cell-num">' + esc(n) + '</th>');
      head += '<th class="cell-num">Результат</th>';
      tb.innerHTML = head;
      const body = document.querySelector('#resultTable tbody');
      body.innerHTML = state.results.map(r => {
        let cells = '<td class="cell-txt">' + esc(r.nomenclature) + '</td><td class="cell-txt">' + esc(r.variant || '') + '</td>';
        if (state.catMode) cells += '<td class="cell-txt">' + esc(r.catLabel) + '</td>';
        cells += '<td class="cell-num">' + fmt(rowMs(r), 2) + '</td>';
        state.savedCols.forEach(n => cells += '<td class="cell-num">' + (r.saved[n] !== undefined ? fmt(r.saved[n], 2) : '—') + '</td>');
        cells += '<td class="cell-num"><b>' + fmt(r.final, 2) + '</b></td>';
        return '<tr>' + cells + '</tr>';
      }).join('');
      document.getElementById('resultSection').style.display = 'block';
    }
    function renderRowSelect() {
      const sel = document.getElementById('rowSelect');
      sel.innerHTML = '<option value="">— выберите строку —</option>' +
        state.results.map((r, i) => '<option value="' + i + '">' + (i + 1) + '. ' + esc(r.nomenclature) + (r.catLabel ? ' / ' + r.catLabel : '') + '</option>').join('');
      document.getElementById('rowHistBox').innerHTML = '';
    }
    document.getElementById('rowSelect').addEventListener('change', e => {
      const i = parseInt(e.target.value);
      const box = document.getElementById('rowHistBox');
      if (isNaN(i)) { box.innerHTML = ''; return; }
      const r = state.results[i];
      box.innerHTML = '<table class="data-table" style="margin-top:8px;"><thead><tr><th>N</th><th>Источник A</th>' +
        '<th>Операция</th><th>Источник B</th><th>Значение B</th><th>Результат шага</th></tr></thead><tbody>' +
        r.hist.map(h => '<tr><td>' + h.n + '</td><td>' + esc(h.srcA) + '</td><td>' + esc(h.op) +
          '</td><td>' + esc(h.srcB) + '</td><td>' + fmt(h.val, 4) + '</td><td><b>' + fmt(h.res, 2) + '</b></td></tr>').join('') +
        '</tbody></table>';
    });

    // Выгрузка в Excel / PDF
    document.getElementById('btnExcel').addEventListener('click', () => {
      if (!state.results) return alert('Сначала выполните расчёт');
      const head = ['Номенклатура', 'Вариант исполнения'];
      if (state.catMode) head.push('Категория');
      head.push('МС'); state.savedCols.forEach(n => head.push(n)); head.push('Результат');
      const aoa = [head];
      state.results.forEach(r => {
        const row = [r.nomenclature, r.variant];
        if (state.catMode) row.push(r.catLabel || '');
        row.push(+rowMs(r).toFixed(4));
        state.savedCols.forEach(n => row.push(r.saved[n] !== undefined ? +r.saved[n].toFixed(4) : ''));
        row.push(+r.final.toFixed(4));
        aoa.push(row);
      });
      const ws = XLSX.utils.aoa_to_sheet(aoa);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Расчёт');
      XLSX.writeFile(wb, 'constructor-batch-' + new Date().toISOString().slice(0, 10) + '.xlsx');
    });
    document.getElementById('btnPrint').addEventListener('click', () => window.print());

    // Экспорт / импорт JSON / обновление
    document.getElementById('btnExportJson').addEventListener('click', () => {
      syncValues(state);
      const payload = { format: 'pricing-constructor', version: 1, mode: 'batch',
        pageTitle: document.title, savedAt: new Date().toISOString(),
        fileName: state.fileName, catMode: state.catMode, values: state.values,
        steps: state.steps, savedCols: state.savedCols, results: state.results };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'constructor-batch-' + new Date().toISOString().slice(0, 10) + '.json';
      a.click(); URL.revokeObjectURL(a.href);
    });
    document.getElementById('importJson').addEventListener('change', e => {
      const file = e.target.files[0]; if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const p = JSON.parse(reader.result);
          if (p.format !== 'pricing-constructor' || p.mode !== 'batch')
            return alert('Это не файл пакетного конструктора.');
          state.fileName = p.fileName || ''; state.catMode = !!p.catMode;
          state.values = Object.assign(valuesMap(), p.values || {});
          state.steps = (p.steps || []).map(migrateStep);
          state.savedCols = p.savedCols || [];
          state.results = p.results || null;
          document.getElementById('catMode').checked = state.catMode;
          renderGroups(state, 'groupsBox');
          renderSteps();
          if (state.results) { renderResults(); renderRowSelect(); }
          document.getElementById('fileInfo').innerHTML = 'Файл: <b>' + esc(state.fileName) + '</b> (из JSON)';
        } catch (err) { alert('Не удалось прочитать файл.'); }
        e.target.value = '';
      };
      reader.readAsText(file);
    });
    document.getElementById('btnRefresh').addEventListener('click', () => {
      state.results = null; state.savedCols = [];
      document.getElementById('resultSection').style.display = 'none';
      document.getElementById('rowHistBox').innerHTML = '';
    });

    renderGroups(state, 'groupsBox');
    renderSteps();
  }

  return { init: function(mode) { if (mode === 'batch') initBatch(); else initSingle(); } };
})();