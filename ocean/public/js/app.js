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
    success: 'border-aqua/50 bg-aqua-soft text-[#256B70]',
    error: 'border-blush bg-blush-soft text-[#6B3F3C]',
    match: 'border-blush bg-blush-soft text-[#5F3B39]',
  };

  const node = document.createElement('div');
  node.className = `pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-xl border px-4 py-3 text-sm shadow-lift animate-rise ${tones[type] || tones.info}`;
  node.innerHTML = `<span class="mt-0.5 h-2 w-2 shrink-0 rounded-full ${type === 'error' || type === 'match' ? 'bg-[#B07976]' : 'bg-aqua'}"></span>`;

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
  close.innerHTML = '<svg viewBox="0 0 24 24" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>';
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
    toast(`${payload.partnerName || 'Partner'} juga siap belajar bersamamu.`, {
      type: 'match',
      href: `/room/${payload.roomId}`,
      linkLabel: 'Buka ruang belajar',
      duration: 15000,
    });
  });

  return socket;
}

function initGlobalUi() {
  document.querySelectorAll('[data-logout]').forEach((button) => {
    button.addEventListener('click', async () => {
      button.disabled = true;
      try {
        const payload = await csrfFetch('/api/logout', { method: 'POST' });
        window.location.href = payload?.redirectTo || '/';
      } catch (error) {
        toast(error.message, { type: 'error' });
        button.disabled = false;
      }
    });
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
  socket: initSocket(),
};

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initGlobalUi);
} else {
  initGlobalUi();
}