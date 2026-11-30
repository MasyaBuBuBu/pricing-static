// ===== Модуль обмена и печати (js/share.js) =====
// Один на все страницы: выгрузка/загрузка JSON, печать в PDF.
const PricingShare = {

  // Выгрузка состояния страницы в JSON-файл
  exportJson(state) {
    const payload = {
      format: 'pricing-app-calc',
      version: 1,
      page: state.page,
      pageTitle: document.title,
      savedAt: new Date().toISOString(),
      rows: state.rows,
      coefficients: state.coefficients,
      categoryPrices: state.categoryPrices,
      results: state.results
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = state.page + '-raschet-' + new Date().toISOString().slice(0, 10) + '.json';
    a.click();
    URL.revokeObjectURL(a.href);
  },

  // Загрузка JSON-файла. onLoaded(state) вызовется, если файл корректный
  importJson(inputElement, onLoaded) {
    const file = inputElement.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const payload = JSON.parse(reader.result);
        if (payload.format !== 'pricing-app-calc') {
          alert('Это не файл расчёта pricing-app. Загрузите JSON, сохранённый кнопкой «Сохранить JSON».');
          return;
        }
        if (payload.version !== 1) {
          alert('Файл создан в другой версии приложения (версия ' + payload.version + ').');
          return;
        }
        if (typeof onLoaded === 'function') onLoaded(payload);
      } catch (e) {
        alert('Не удалось прочитать файл: похоже, он повреждён.');
      }
      inputElement.value = ''; // чтобы тот же файл можно было выбрать повторно
    };
    reader.readAsText(file);
  },

  // Печать страницы в PDF средствами браузера
  printPdf() { window.print(); }
};
