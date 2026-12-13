const contextNode = document.getElementById('app-context');
let context = { csrfToken: '', userId: null, userName: '', appName: 'OceanStudy' };

if (contextNode) {
  try {
    context = { ...context, ...JSON.parse(contextNode.textContent) };
  } catch {
    /* biarkan default */
  }
}

function toast(message, options = {}) {
  const root = document.getElementById('toast-root');
  if (!root) return;

  const type = options.type || 'info';
  const tones = {
    info: 'border-line bg-surface text-slate',
    success: 'border-aqua/50 bg-aqua-soft text-action-hover',
    error: 'border-coral bg-coral-soft text-coral-hover',
    match: 'border-coral/50 bg-coral-soft text-coral-hover',
  };

  const node = document.createElement('div');
  node.className = `pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-xl border px-4 py-3 text-sm shadow-lift animate-rise ${tones[type] || tones.info}`;
  node.innerHTML = `<span class="mt-0.5 h-2 w-2 shrink-0 rounded-full ${type === 'error' || type === 'match' ? 'bg-coral' : 'bg-aqua'}"></span>`;

  const body = document.createElement('div');
  body.className = 'min-w-0 flex-1';

  const text = document.createElement('p');
  text.className = 'leading-relaxed';
  text.textContent = message;
  body.appendChild(text);

  if (options.href) {
    const link = document.createElement('a');
    link.href = options.href;
    link.className = 'mt-1.5 inline-flex text-[12px] font-semibold underline underline-offset-2';
    link.textContent = options.linkLabel || 'Buka sekarang';
    body.appendChild(link);
  }

  node.appendChild(body);

  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'shrink-0 rounded-md p-0.5 opacity-60 transition hover:opacity-100';
  close.setAttribute('aria-label', 'Tutup notifikasi');
  close.innerHTML = '<svg viewBox="0 0 24 24" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>';
  close.addEventListener('click', () => node.remove());
  node.appendChild(close);

  root.appendChild(node);
  window.setTimeout(() => node.remove(), options.duration ?? 6000);
}

async function csrfFetch(url, options = {}) {
  const headers = new Headers(options.headers || {});
  headers.set('x-csrf-token', context.csrfToken);

  if (options.body && !headers.has('content-type')) {
    headers.set('content-type', 'application/json');
  }

  const response = await fetch(url, {
    credentials: 'same-origin',
    ...options,
    headers,
  });

  if (response.status === 401) {
    window.location.href = '/';
    throw new Error('Sesi berakhir.');
  }

  let payload = null;

  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    throw new Error(payload?.error || `Permintaan gagal (${response.status}).`);
  }

  return payload;
}

function initSocket() {
  if (!window.io || !context.userId) {
    return null;
  }

  const socket = window.io({ withCredentials: true });

  socket.on('match:new', (payload) => {
    const memberCount = Number(payload.memberCount) || 0;
    const message = memberCount >= 3
      ? `${payload.partnerName || 'Partner'} membuka grup belajar (${memberCount} anggota).`
      : `${payload.partnerName || 'Partner'} juga siap belajar bersamamu.`;

    toast(message, {
      type: 'match',
      href: `/room/${payload.roomId}`,
      linkLabel: memberCount >= 3 ? 'Buka grup' : 'Buka ruang belajar',
      duration: 15000,
    });
  });

  return socket;
}

/**
 * Dialog konfirmasi berbasis elemen <dialog> agar fokus terkunci dan
 * tombol Escape berperilaku standar. Mengembalikan Promise<boolean>.
 */
function createConfirm() {
  const dialog = document.getElementById('confirm-dialog');
  if (!dialog || typeof dialog.showModal !== 'function') {
    return (options = {}) => Promise.resolve(window.confirm(options.message || 'Lanjutkan tindakan ini?'));
  }

  const heading = dialog.querySelector('[data-confirm-heading]');
  const body = dialog.querySelector('[data-confirm-body]');
  const accept = dialog.querySelector('[data-confirm-accept]');
  const cancel = dialog.querySelector('[data-confirm-cancel]');
  const cancelBase = cancel.className;

  let resolver = null;
  let lastFocused = null;

  function settle(result) {
    if (!resolver) return;
    const resolve = resolver;
    resolver = null;

    if (dialog.open) dialog.close();
    resolve(result);
  }

  accept.addEventListener('click', () => settle(true));
  cancel.addEventListener('click', () => settle(false));

  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    settle(false);
  });

  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) settle(false);
  });

  dialog.addEventListener('close', () => {
    if (lastFocused && typeof lastFocused.focus === 'function') {
      lastFocused.focus();
    }
    lastFocused = null;
  });

  return (options = {}) => {
    if (resolver) settle(false);

    heading.textContent = options.title || 'Konfirmasi';
    body.textContent = options.message || 'Lanjutkan tindakan ini?';
    accept.textContent = options.confirmLabel || 'Lanjutkan';
    cancel.textContent = options.cancelLabel || 'Batal';
    const toneClass = options.tone === 'danger'
      ? 'bg-coral text-white hover:bg-coral-hover active:bg-coral-hover'
      : 'bg-action text-white hover:bg-action-hover active:bg-action-hover';

    accept.className = `btn min-h-[40px] px-4 text-xs ${toneClass}`;
    cancel.className = cancelBase;

    lastFocused = document.activeElement;
    dialog.showModal();
    accept.focus();

    return new Promise((resolve) => {
      resolver = resolve;
    });
  };
}

const confirmAction = createConfirm();

async function performLogout(button) {
  const confirmed = await confirmAction({
    title: 'Keluar dari OceanStudy?',
    message: 'Sesi belajar dan data aktivitasmu akan dihapus. Koneksi ruang chat juga ditutup.',
    confirmLabel: 'Keluar',
    cancelLabel: 'Tetap di sini',
    tone: 'danger',
  });

  if (!confirmed) return;

  if (button) button.disabled = true;

  try {
    // Putuskan socket lebih dulu agar tidak ada notifikasi yang masuk
    // setelah sesi dihancurkan di server.
    window.Ocean.socket?.disconnect();
    const payload = await csrfFetch('/api/logout', { method: 'POST' });
    window.location.replace(payload?.redirectTo || '/');
  } catch (error) {
    toast(error.message, { type: 'error' });
    if (button) button.disabled = false;
  }
}

function initGlobalUi() {
  document.querySelectorAll('[data-logout]').forEach((button) => {
    button.addEventListener('click', () => performLogout(button));
  });

  document.querySelectorAll('[data-flash]').forEach((flash) => {
    const stack = flash.closest('[data-flash-stack]');

    const remove = () => {
      flash.remove();

      if (stack && !stack.querySelector('[data-flash]')) {
        stack.remove();
      }
    };

    const dismiss = flash.querySelector('[data-dismiss]');
    dismiss?.addEventListener('click', remove);
    window.setTimeout(remove, 7000);
  });
}

window.Ocean = {
  context,
  toast,
  csrfFetch,
  confirm: confirmAction,
  socket: initSocket(),
};

if (context.userId) {
  const heartbeat = () => fetch('/api/presence', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'x-csrf-token': context.csrfToken },
  }).catch(() => {});
  window.setInterval(heartbeat, 20_000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') heartbeat();
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initGlobalUi);
} else {
  initGlobalUi();
}
