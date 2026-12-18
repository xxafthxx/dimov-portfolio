// Click any screenshot in a case study to see it full size.
(() => {
  const imgs = [...document.querySelectorAll('.case-page main figure img, .case-page main [class*="phone"] img, .case-page main [class*="shot"] img')]
    .filter(img => !img.closest('a') && !img.closest('[data-compare]') && !img.closest('.sa-scroll-page'));
  if (!imgs.length) return;
  const box = document.createElement('div');
  box.className = 'lightbox';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.innerHTML = '<button type="button" aria-label="Close">×</button><img alt=""><p></p>';
  document.body.appendChild(box);
  const big = box.querySelector('img');
  const cap = box.querySelector('p');
  let last = null;
  const close = () => { box.classList.remove('open'); document.body.classList.remove('lightbox-open'); last?.focus(); };
  imgs.forEach(img => {
    img.classList.add('zoomable');
    img.tabIndex = 0;
    const open = () => {
      last = img;
      big.src = img.currentSrc || img.src;
      big.alt = img.alt;
      cap.textContent = img.alt || '';
      box.classList.add('open');
      document.body.classList.add('lightbox-open');
      box.scrollTop = 0;
      box.querySelector('button').focus();
    };
    img.addEventListener('click', open);
    img.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
  });
  box.addEventListener('click', close);
  addEventListener('keydown', e => { if (e.key === 'Escape' && box.classList.contains('open')) close(); });
})();
