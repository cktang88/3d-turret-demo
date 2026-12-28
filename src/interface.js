const paths = {
  sound: 'M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8M19 5q7 7 0 14',
  silent: 'M3 9h4l5-5v16l-5-5H3zM16 9l6 6m0-6-6 6',
  aim: 'M12 1v6m0 10v6M1 12h6m10 0h6M12 12h.01M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0',
  tools: 'M3 6h4m4 0h10M3 18h10m4 0h4M7 3h4v6H7zM13 15h4v6h-4z',
  map: 'M2 5l7-3 6 3 7-3v17l-7 3-6-3-7 3zM9 2v17m6-14v17',
  pause: 'M8 5v14m8-14v14',
  play: 'M6 4v16l14-8z',
  full: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4 3q-1 .5-1 2m0 3h.01',
  left: 'M15 6l-6 6 6 6',
  right: 'M9 6l6 6-6 6',
  arrow: 'M2 4l20 8-20 8 5-8z',
  reset: 'M3 4v6h6M3 10a9 9 0 1 1 1 7',
};
export function icon(id) {
  return `<svg viewBox="0 0 24 24" fill="${id === 'arrow' ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="${id === 'pause' ? 3 : 1.8}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[id]}"/></svg>`;
}
export const $ = (id) => document.getElementById(id);
export function setup() {
  for (const el of document.querySelectorAll('[data-icon]')) {
    el.insertAdjacentHTML('afterbegin', icon(el.dataset.icon));
    if (el.title) el.setAttribute('aria-label', el.title);
  }
  for (const btn of document.querySelectorAll('[data-open]:not([data-workshop])'))
    btn.onclick = () => $(btn.dataset.open).showModal();
  for (const dialog of document.querySelectorAll('dialog')) {
    dialog.insertAdjacentHTML('afterbegin', '<button class="close" aria-label="Close">×</button>');
    dialog.onclick = (e) => {
      if (e.target.closest('.close,.done,.target-item') || (e.target === dialog && !dialog.matches(':hover')))
        dialog.close();
    };
  }
}
