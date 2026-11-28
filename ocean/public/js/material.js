const tabButtons = Array.from(document.querySelectorAll('[data-tab-target]'));
const panels = Array.from(document.querySelectorAll('[data-tab-panel]'));

function activateTab(key, scroll = false) {
  const target = tabButtons.find((button) => button.dataset.tabTarget === key);
  if (!target) return;

  tabButtons.forEach((button) => {
    const active = button === target;
    button.classList.toggle('tab-btn-active', active);
    button.setAttribute('aria-selected', String(active));
  });

  panels.forEach((panel) => {
    panel.classList.toggle('hidden', panel.id !== `panel-${key}`);
  });

  if (scroll) {
    const reader = document.querySelector('[role="tablist"]');
    reader?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

tabButtons.forEach((button) => {
  button.addEventListener('click', () => activateTab(button.dataset.tabTarget));
});

if (window.location.hash === '#panel-files') {
  activateTab('files', true);
} else if (window.location.hash === '#panel-full') {
  activateTab('full', true);
}