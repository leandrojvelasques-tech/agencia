(() => {
  'use strict';
  const hero = document.querySelector('.lv-hero');
  if (!hero) return;

  // Usar el mismo evento y el mismo estado que el carrusel del servidor.
  const card = document.querySelector('#news-events-track .news-card--agents:not(.is-finished)');
  const event = document.querySelector('.lv-event');
  if (card && event) {
    const link = card.querySelector('h3 a');
    const meta = card.querySelector('.news-meta span')?.textContent.trim() || '';
    const date = meta.match(/^(\d{1,2}) de (\p{L}+)/u);
    if (link && date) {
      event.querySelector('.lv-date strong').textContent = date[1];
      event.querySelector('.lv-date span').textContent = date[2].slice(0, 3);
      event.querySelector('h2').textContent = link.textContent;
      event.querySelector('a').href = link.href;
      const status = card.querySelector('.news-status')?.textContent.trim();
      const kicker = card.querySelector('.news-kicker')?.textContent.trim();
      event.querySelector('.lv-event-details').textContent = [meta, kicker, status].filter(Boolean).join(' · ');
      event.hidden = false;
    }
  }

  const options = document.querySelector('.lv-photo-options');
  const buttons = options.querySelectorAll('button');
  function selectPhoto(chosen) {
    buttons.forEach(button => {
      button.setAttribute('aria-pressed', String(button === chosen));
      document.getElementById(button.getAttribute('aria-controls')).hidden = button !== chosen;
    });
  }
  buttons.forEach(button => button.addEventListener('click', () => selectPhoto(button)));
  selectPhoto(buttons[0]);
  options.hidden = false;
})();
