// ===== Общий модуль статической версии pricing-app =====
// Порт CalculationService.java на JavaScript: формулы и округления повторены 1:1.
const PricingCommon = (() => {

  // ---------- Справочники ----------
  const COEFF_NAMES = {
    packaging: 'К упаковка', nds: 'К НДС', logistics_internal: 'К логистика (внутренняя)',
    taxes: 'К налоги', deductions: 'К отчисления', office: 'К офисные расходы',
    profit: 'К целевая прибыль', logistics_external: 'К логистика (внешняя)',
    delivery: 'Доставка', profit_markup: 'К прибыли', nds_cis: 'К НДС СНГ',
    promo_biv: 'К акция БиВ', box_120: 'ящик 120', box_140: 'ящик 140',
    box_155: 'ящик 155', box_180: 'ящик 180'
  };
  // Значения на 30.11.2026 перенесены из базы (последние записи coefficient_values)
  const DEFAULT_COEFFS = {
    packaging: 1.05, nds: 1.22, logistics_internal: 1.015, taxes: 1.39,
    deductions: 1.3, office: 1.2, profit: 1.05, logistics_external: 1.0,
    delivery: 0, profit_markup: 2.5, nds_cis: 1.0, promo_biv: 0.95,
    box_120: 0, box_140: 0, box_155: 0, box_180: 0
  };
  const DEFAULT_PRICES = [300, 400, 550, 760, 1100, 1600]; // Категория 0..5

  // ---------- Округление как в Java BigDecimal ----------
  function halfUp(x, s) {
    if (!isFinite(x)) return 0;
    const f = Math.pow(10, s), e = 1e-9;
    return x >= 0 ? Math.round(x * f + e) / f : Math.round(x * f - e) / f;
  }
  function roundToHundreds(x) { return halfUp(x / 100, 0) * 100; }
  function num(v) { const n = parseFloat(String(v).replace(',', '.')); return isNaN(n) ? 0 : n; }
  function fmt(v, d) {
    if (v === null || v === undefined || isNaN(v)) return '—';
    return v.toLocaleString('ru-RU', { minimumFractionDigits: d, maximumFractionDigits: d });
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g,
      m => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
  }

  // ---------- Хранилище настроек (localStorage) ----------
  function getStore(key, fallback) {
    try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; }
    catch (e) { return fallback; }
  }
  function setStore(key, val) { localStorage.setItem(key, JSON.stringify(val)); }
  function getCoeffs() { return Object.assign({}, DEFAULT_COEFFS, getStore('pricing.coeffs', {})); }
  function saveCoeffs(part) { setStore('pricing.coeffs', Object.assign(getCoeffs(), part)); }
  function getPrices() { const saved = getStore('pricing.prices', null); return saved || DEFAULT_PRICES.slice(); }
  function savePrice(i, v) { const a = getPrices(); a[i] = v; setStore('pricing.prices', a); }
  function resetAll() { localStorage.removeItem('pricing.coeffs'); localStorage.removeItem('pricing.prices'); }

  // ---------- Формулы (порт CalculationService.java) ----------
  function calcBaseRow(r, catIndex, prices, c) {
    const catPrice = prices[catIndex] !== undefined ? prices[catIndex] : 0;
    const ps = num(r.planCost), rt = num(r.fabricMeters), so = num(r.pieceCost);
    const kUpakovka = num(c.packaging) || 1.05;
    let kNds = num(c.nds); if (kNds === 0) kNds = 1;
    const kLogIn = num(c.logistics_internal) || 1;
    const kNalogi = num(c.taxes) || 1.39;
    const kOtch = num(c.deductions) || 1.3;
    const kOffice = num(c.office) || 1.2;
    const kProfit = num(c.profit) || 1.05;
    const kLogEx = num(c.logistics_external) || 1;
    const kDelivery = num(c.delivery);

    const msWithNds = ps * kUpakovka + rt * catPrice;
    const ms = halfUp(msWithNds / kNds, 4) * kLogIn; // divide scale4, затем умножение без округления
    const fzp = so * kNalogi * kOtch;
    const tz = fzp + fzp * kOffice;
    const fs = halfUp((ms + tz) * kProfit * kLogEx, 2);
    const alliance = halfUp(fs * kNds + kDelivery, 2);
    return { nomenclature: r.nomenclature, variant: r.variant, categoryName: 'Категория ' + catIndex,
             catIndex: catIndex, ms: halfUp(ms, 2), tz: halfUp(tz, 2), fs: fs, alliance: alliance };
  }
  function boxSum(c) { return num(c.box_120) + num(c.box_140) + num(c.box_155) + num(c.box_180); }

  const CALC = {
    fs: (rows, p, c) => rows.map(r => {
      const out = [];
      for (let cat = 0; cat <= 5; cat++) {
        const cr = calcBaseRow(r, cat, p, c);
        cr.price = halfUp(cr.fs, 0);
        out.push(cr);
      }
      return out;
    }).flat(),
    alliance: (rows, p, c) => rows.map(r => {
      const out = [];
      for (let cat = 0; cat <= 5; cat++) {
        const cr = calcBaseRow(r, cat, p, c);
        cr.price = halfUp(cr.alliance, 0);
        out.push(cr);
      }
      return out;
    }).flat(),
    'bc-kat': (rows, p, c) => {
      const km = num(c.profit_markup) || 2.5, S = boxSum(c);
      const out = [];
      rows.forEach(r => { for (let cat = 0; cat <= 5; cat++) {
        const cr = calcBaseRow(r, cat, p, c);
        cr.bcKat = halfUp(cr.alliance * km + S, 0);
        cr.price = cr.bcKat; out.push(cr);
      }});
      return out;
    },
    'bc-biv': (rows, p, c) => {
      const km = num(c.profit_markup) || 2.5, promo = num(c.promo_biv) || 0.95,
            kNdsCis = num(c.nds_cis) || 1, S = boxSum(c);
      return rows.map(r => {
        const cr0 = calcBaseRow(r, 0, p, c);
        const bcKat0 = cr0.alliance * km;
        let biv = halfUp(bcKat0 * promo / kNdsCis, 2);
        biv = roundToHundreds(biv) + S;
        return { nomenclature: cr0.nomenclature, variant: cr0.variant, actionName: 'БиВ',
                 ms: cr0.ms, tz: cr0.tz, fs: cr0.fs, alliance: cr0.alliance,
                 bcKat0: halfUp(bcKat0, 2), price: halfUp(biv, 0) };
      });
    },
    'bc-lc': (rows, p, c) => {
      const km = num(c.profit_markup) || 2.5, kNdsCis = num(c.nds_cis) || 1, S = boxSum(c);
      return rows.map(r => {
        const cr0 = calcBaseRow(r, 0, p, c), cr1 = calcBaseRow(r, 1, p, c);
        const bcKat0 = cr0.alliance * km, bcKat1 = cr1.alliance * km;
        let lc = halfUp((bcKat0 + bcKat1) / 2, 2);
        lc = halfUp(lc / kNdsCis, 2);
        lc = roundToHundreds(lc) + S;
        return { nomenclature: cr0.nomenclature, variant: cr0.variant, actionName: 'ЛЦ',
                 ms: cr0.ms, tz: cr0.tz, fs: cr0.fs, alliance: cr0.alliance,
                 bcKat0: halfUp(bcKat0, 2), bcKat1: halfUp(bcKat1, 2), price: halfUp(lc, 0) };
      });
    },
    'bc-tl': (rows, p, c) => {
      const km = num(c.profit_markup) || 2.5, kNdsCis = num(c.nds_cis) || 1, S = boxSum(c);
      return rows.map(r => {
        const cr1 = calcBaseRow(r, 1, p, c), cr2 = calcBaseRow(r, 2, p, c);
        const bcKat1 = cr1.alliance * km, bcKat2 = cr2.alliance * km;
        let tl = halfUp((bcKat1 + bcKat2) / 2, 2);
        tl = halfUp(tl / kNdsCis, 2);
        tl = roundToHundreds(tl) + S;
        return { nomenclature: cr1.nomenclature, variant: cr1.variant, actionName: 'TL',
                 ms: cr1.ms, tz: cr1.tz, fs: cr1.fs, alliance: cr1.alliance,
                 bcKat1: halfUp(bcKat1, 2), bcKat2: halfUp(bcKat2, 2), price: halfUp(tl, 0) };
      });
    }
  };

  // ---------- Разбор Excel (SheetJS) ----------
  function parseExcel(file, done) {
    const reader = new FileReader();
    reader.onload = e => {
      try {
        const wb = XLSX.read(new Uint8Array(e.target.result), { type: 'array', codepage: 65001 });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const grid = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '' });
        let hIdx = -1;
        for (let i = 0; i < Math.min(grid.length, 20); i++) {
          if (grid[i].some(c => /номенклатур|код/i.test(String(c)))) { hIdx = i; break; }
        }
        if (hIdx < 0) return done('Не найдена строка заголовков со столбцом «Номенклатура»');
        const head = grid[hIdx].map(String);
        const idx = {};
        head.forEach((h, j) => {
          if (idx.nom === undefined && /номенклатур|код/i.test(h)) idx.nom = j;
          else if (idx.variant === undefined && /вариант/i.test(h)) idx.variant = j;
          else if (idx.ps === undefined && /планов|\bпс\b/i.test(h)) idx.ps = j;
          else if (idx.so === undefined && /сдельн|\bсо\b/i.test(h)) idx.so = j;
          else if (idx.rt === undefined && /расход ткани|\bрт\b/i.test(h)) idx.rt = j;
        });
        if (idx.ps === undefined || idx.so === undefined || idx.rt === undefined)
          return done('Не найдены столбцы ПС / СО / РТ. Проверьте заголовки файла.');
        const rows = [];
        for (let i = hIdx + 1; i < grid.length; i++) {
          const g = grid[i];
          const nom = idx.nom !== undefined ? String(g[idx.nom] || '').trim() : '';
          if (!nom && !num(g[idx.ps]) && !num(g[idx.so]) && !num(g[idx.rt])) continue;
          rows.push({
            nomenclature: nom,
            variant: idx.variant !== undefined ? String(g[idx.variant] || '').trim() : '',
            planCost: num(g[idx.ps]),
            pieceCost: num(g[idx.so]),
            fabricMeters: num(g[idx.rt])
          });
        }
        if (!rows.length) return done('В файле не найдено ни одной строки данных');
        done(null, rows);
      } catch (err) { done('Ошибка чтения файла: ' + err.message); }
    };
    reader.readAsArrayBuffer(file);
  }

  // ---------- Инициализация страницы расчёта ----------
  function initPage(config) {
    const state = { page: config.slug, rows: [], results: null };

    document.body.dataset.pageTitle = config.title;
    document.body.dataset.printDate = new Date().toLocaleDateString('ru-RU');
    document.getElementById('formulaText').innerHTML = config.formulaHtml;

    // --- Коэффициенты ---
    const coeffBody = document.getElementById('coeffTableBody');
    config.coeffCodes.forEach(code => {
      const tr = document.createElement('tr');
      tr.innerHTML = '<td>' + COEFF_NAMES[code].replace(/К /g, '<i>К</i> ') + '</td>' +
        '<td class="curr-coeff" data-code="' + code + '"></td>' +
        '<td><input type="number" step="0.000001" class="input-new" id="new-coeff-' + code + '"></td>' +
        '<td><button class="btn-save-row" data-save-coeff="' + code + '">Сохранить</button></td>';
      coeffBody.appendChild(tr);
    });
    renderCoeffs();
    coeffBody.addEventListener('click', e => {
      const btn = e.target.closest('[data-save-coeff]');
      if (!btn) return;
      const code = btn.dataset.saveCoeff;
      const val = parseFloat(document.getElementById('new-coeff-' + code).value);
      if (isNaN(val)) return alert('Введите число');
      saveCoeffs({ [code]: val }); renderCoeffs();
    });

    // --- Цены категорий ---
    const priceBody = document.getElementById('priceTableBody');
    for (let i = 0; i <= 5; i++) {
      const tr = document.createElement('tr');
      tr.innerHTML = '<td>Категория ' + i + '</td>' +
        '<td class="curr-price" data-cat="' + i + '"></td>' +
        '<td><input type="number" step="0.01" class="input-new" id="new-price-' + i + '"></td>' +
        '<td><button class="btn-save-row" data-save-price="' + i + '">Сохранить</button></td>';
      priceBody.appendChild(tr);
    }
    renderPrices();
    priceBody.addEventListener('click', e => {
      const btn = e.target.closest('[data-save-price]');
      if (!btn) return;
      const cat = parseInt(btn.dataset.savePrice);
      const val = parseFloat(document.getElementById('new-price-' + cat).value);
      if (isNaN(val)) return alert('Введите число');
      savePrice(cat, val); renderPrices();
    });

    function renderCoeffs() {
      const c = getCoeffs();
      coeffBody.querySelectorAll('.curr-coeff').forEach(td => {
        td.textContent = c[td.dataset.code] !== undefined ? c[td.dataset.code] : '—';
      });
    }
    function renderPrices() {
      const p = getPrices();
      priceBody.querySelectorAll('.curr-price').forEach(td => {
        td.textContent = p[td.dataset.cat] !== undefined ? p[td.dataset.cat] : '—';
      });
    }

    // --- Загрузка Excel ---
    document.getElementById('uploadBtn').addEventListener('click', () => {
      const file = document.getElementById('file').files[0];
      if (!file) return alert('Выберите файл');
      const msg = document.getElementById('uploadMsg');
      msg.textContent = 'Загрузка...'; msg.style.color = '';
      parseExcel(file, (err, rows) => {
        if (err) { msg.textContent = '❌ ' + err; msg.style.color = 'red'; return; }
        state.rows = rows;
        msg.textContent = '✅ Загружено. Строк: ' + rows.length; msg.style.color = 'green';
        renderParsed();
        document.getElementById('calcBtn').disabled = false;
      });
    });

    function renderParsed() {
      const tbody = document.querySelector('#parsedTable tbody');
      tbody.innerHTML = '';
      state.rows.forEach(r => {
        const tr = document.createElement('tr');
        tr.innerHTML = '<td class="cell-txt">' + esc(r.nomenclature) + '</td><td class="cell-txt">' + esc(r.variant) + '</td><td class="cell-num">' +
          fmt(r.planCost) + '</td><td class="cell-num">' + fmt(r.pieceCost) + '</td><td class="cell-num">' + fmt(r.fabricMeters) + '</td>';
        tbody.appendChild(tr);
      });
      document.getElementById('parsedCount').textContent = 'Всего строк: ' + state.rows.length;
      document.getElementById('parsedSection').style.display = 'block';
    }

    // --- Расчёт ---
    document.getElementById('calcBtn').addEventListener('click', () => {
      if (!state.rows.length) return alert('Сначала загрузите Excel-файл');
      state.results = CALC[config.slug](state.rows, getPrices(), getCoeffs());
      renderResults();
    });

    function renderResults() {
      const tbody = document.querySelector('#resultTable tbody');
      tbody.innerHTML = '';
      state.results.forEach(r => {
        const tr = document.createElement('tr');
        tr.innerHTML = config.resultCols.map(col => {
          const val = r[col.key];
          if (val === null || val === undefined || val === '') return '<td class="cell-empty">—</td>';
          if (col.text) return '<td class="cell-txt">' + esc(val) + '</td>';
          return '<td class="cell-num">' + (col.bold ? '<b>' + fmt(val, col.digits) + '</b>' : fmt(val, col.digits)) + '</td>';
        }).join('');
        tbody.appendChild(tr);
      });
      document.querySelectorAll('#resultTable thead th').forEach((th, i) => {
        const col = config.resultCols[i];
        if (!col) return;
        th.classList.toggle('cell-num', !col.text);
        th.classList.toggle('cell-txt', !!col.text);
      });
      document.getElementById('resultSection').style.display = 'block';
    }

    // --- Скачивание таблиц ---
    function downloadCsv(rows, cols, filename) {
      const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
      const lines = [cols.map(c => q(c.name)).join(';')];
      rows.forEach(r => lines.push(cols.map(c => {
        const v = r[c.key];
        return q(typeof v === 'number' ? String(v).replace('.', ',') : v);
      }).join(';')));
      const blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = filename; a.click(); URL.revokeObjectURL(a.href);
    }
    function downloadCsvAoa(aoa, filename) {
      const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
      const lines = aoa.map(row => row.map(v => q(typeof v === 'number' ? String(v).replace('.', ',') : v)).join(';'));
      const blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = filename; a.click(); URL.revokeObjectURL(a.href);
    }
    function downloadXlsx(aoa, filename) {
      const ws = XLSX.utils.aoa_to_sheet(aoa);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'TDSheet');
      XLSX.writeFile(wb, filename);
    }
    // Два формата выгрузки для 1С:
    // verno  — страницы fs, alliance, bc-kat (формат файла «Верно», 7 колонок)
    // bivlc  — страницы bc-biv, bc-lc, bc-tl (формат «Выгрузка для загрузки в 1C БЦ БиВ БЦ ЛЦ БЦ TL», 6 колонок)
    const ONC_FORMATS = {
      verno: {
        headers: ['Номенклатура (Код или Номенклатура)', 'Вариант исполнения', 'Категория', 'Ткань', 'Цена', 'ГУИД', 'Артикул'],
        row: r => [r.nomenclature, r.variant, r.categoryName, '', r.price, '', '']
      },
      bivlc: {
        headers: ['Номенклатура (Код или Наименов.)', 'Вариант исполнения', ' - - - - - - - - - - - - - ', 'Ткань', 'Цена', 'ГУИД'],
        row: r => [r.nomenclature, r.variant, '', '', r.price, '']
      }
    };
    document.getElementById('btnCsv').addEventListener('click', () => {
      if (!state.results) return alert('Сначала выполните расчёт');
      const now = new Date().toISOString().slice(0, 10);
      downloadCsv(state.results, config.csvCols, config.slug + '-tablitsa-' + now + '.csv');
    });
    document.getElementById('btn1c').addEventListener('click', () => {
      if (!state.results) return alert('Сначала выполните расчёт');
      const now = new Date().toISOString().slice(0, 10);
      const f = ONC_FORMATS[config.onecFormat] || ONC_FORMATS.verno;
      const aoa = [f.headers].concat(state.results.map(f.row));
      if (typeof XLSX !== 'undefined') {
        downloadXlsx(aoa, config.slug + '-1c-' + now + '.xlsx');
      } else {
        // Резервная выгрузка, если библиотека не загрузилась
        downloadCsvAoa(aoa, config.slug + '-1c-' + now + '.csv');
      }
    });

    // --- Состояние страницы для JSON ---
    window.collectPageState = () => ({
      page: config.slug, rows: state.rows, coefficients: getCoeffs(),
      categoryPrices: getPrices(), results: state.results
    });
    window.applyPageState = payload => {
      if (payload.page !== config.slug) {
        if (!confirm('Файл расчёта «' + (payload.pageTitle || payload.page) + '» открыт на другой странице. Открыть соответствующую страницу?')) return;
        sessionStorage.setItem('pricing.pendingState', JSON.stringify(payload));
        location.href = '../calc/' + payload.page + '.html';
        return;
      }
      if (payload.coefficients) saveCoeffs(payload.coefficients);
      if (payload.categoryPrices) setStore('pricing.prices', payload.categoryPrices);
      renderCoeffs(); renderPrices();
      if (payload.rows) { state.rows = payload.rows; renderParsed(); document.getElementById('calcBtn').disabled = false; }
      if (payload.results) { state.results = payload.results; renderResults(); }
    };

    // Передача JSON с главной страницы
    const pending = sessionStorage.getItem('pricing.pendingState');
    if (pending) {
      sessionStorage.removeItem('pricing.pendingState');
      try { window.applyPageState(JSON.parse(pending)); } catch (e) {}
    }

    // Панель обмена
    document.getElementById('btnExportJson').addEventListener('click', () => PricingShare.exportJson(window.collectPageState()));
    document.getElementById('importJson').addEventListener('change', e => PricingShare.importJson(e.target, window.applyPageState));
    document.getElementById('btnPrint').addEventListener('click', () => PricingShare.printPdf());
  }

  return { initPage, getCoeffs, getPrices, saveCoeffs, savePrice, resetAll, CALC, fmt, esc, halfUp, COEFF_NAMES };
})();
