// Dimov Site Audit: live audit form and before/after compare.
(() => {
  // The audit form posts straight to the live tool (same domain, /siteaudit/).
  document.querySelectorAll('[data-audit-form]').forEach(form => {
    const error = form.parentElement.querySelector('.audit-form-error');
    // The permission checkbox sits below the form and joins it with form="…".
    const own = form.elements.namedItem('own');
    const url = form.elements.namedItem('url');
    const show = text => {
      if (!error) return;
      error.textContent = text;
      error.classList.add('show');
    };
    form.addEventListener('submit', event => {
      error?.classList.remove('show');
      const value = (url?.value || '').trim();
      if (!/^(https?:\/\/)?[^\s\/.]+\.[^\s]{2,}/i.test(value)) {
        event.preventDefault();
        show('Enter a web address, for example yourbusiness.com');
        url?.focus();
        return;
      }
      if (own && !own.checked) {
        event.preventDefault();
        show('Please confirm you own this website or have permission to assess it.');
        own.focus();
        return;
      }
      const button = form.querySelector('button');
      if (button) { button.disabled = true; button.textContent = 'Opening the report…'; }
    });
  });

  // Drag (or use arrow keys on) the slider to reveal the redesign.
  document.querySelectorAll('[data-compare]').forEach(box => {
    const range = box.querySelector('input[type="range"]');
    if (!range) return;
    const set = () => box.style.setProperty('--pos', `${range.value}%`);
    range.addEventListener('input', set);
    set();
  });
})();
