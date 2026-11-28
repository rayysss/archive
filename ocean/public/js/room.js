const roomNode = document.getElementById('room-data');

if (roomNode) {
  const room = JSON.parse(roomNode.textContent);
  const roomId = room.roomId;
  const currentUserId = Number(room.userId);

  const messagesEl = document.querySelector('[data-messages]');
  const composer = document.querySelector('[data-composer]');
  const input = document.querySelector('[data-chat-input]');
  const snippetToggle = document.querySelector('[data-snippet-toggle]');
  const sendButton = document.querySelector('[data-send]');
  const typingEl = document.querySelector('[data-typing]');
  const memberCountEl = document.querySelector('[data-member-count]');
  const endedBanner = document.querySelector('[data-ended-banner]');
  const endedNote = document.querySelector('[data-ended-note]');
  const endButton = document.querySelector('[data-end-room]');
  const cheatDrawer = document.querySelector('[data-cheat-drawer]');
  const cheatOpen = document.querySelector('[data-cheat-open]');
  const cheatClose = document.querySelector('[data-cheat-close]');
  const cheatBackdrop = document.querySelector('[data-cheat-backdrop]');

  const socket = window.Ocean.socket;
  const seenIds = new Set();
  let ended = room.status !== 'active';
  let typingTimer = null;
  let partnerTypingTimer = null;
  let sending = false;

  const participantNames = new Map(
    (room.participants || []).map((participant) => [Number(participant.id), participant.name])
  );

  const timeFormatter = new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit' });

  function formatTime(value) {
    if (!value) return '';
    const normalized = String(value).includes('T') ? String(value) : String(value).replace(' ', 'T');
    const date = new Date(normalized);
    return Number.isNaN(date.getTime()) ? '' : timeFormatter.format(date);
  }

  function scrollToBottom() {
    if (messagesEl) messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  function initials(name) {
    return String(name || 'OS')
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('') || 'OS';
  }

  function appendMessage(message) {
    if (!messagesEl) return;
    if (message.id && seenIds.has(Number(message.id))) return;
    if (message.id) seenIds.add(Number(message.id));

    if (message.message_type === 'system') {
      const wrap = document.createElement('div');
      wrap.className = 'flex justify-center';
      const pill = document.createElement('p');
      pill.className = 'max-w-md rounded-full bg-canvas px-3.5 py-1.5 text-center text-[10.5px] font-medium leading-relaxed text-slate';
      pill.textContent = message.content;
      wrap.appendChild(pill);
      messagesEl.appendChild(wrap);
      scrollToBottom();
      return;
    }

    const mine = Number(message.sender_id) === currentUserId;

    const row = document.createElement('div');
    row.className = `flex ${mine ? 'justify-end' : 'justify-start'}`;

    const column = document.createElement('div');
    column.className = 'max-w-[85%] sm:max-w-[78%]';

    if (!mine) {
      const sender = document.createElement('p');
      sender.className = 'mb-1 pl-1 text-[10px] font-semibold text-slate';
      sender.textContent = message.sender_name || room.partnerName || 'Partner';
      column.appendChild(sender);
    }

    const bubble = document.createElement('div');
    bubble.className = mine
      ? 'rounded-2xl rounded-br-md bg-action px-3.5 py-2.5 text-[13px] leading-relaxed text-white'
      : 'rounded-2xl rounded-bl-md border border-line bg-surface px-3.5 py-2.5 text-[13px] leading-relaxed text-slate';

    if (message.message_type === 'snippet') {
      const pre = document.createElement('pre');
      pre.className = `overflow-x-auto font-mono text-[11.5px] leading-relaxed ${mine ? 'text-white' : 'text-ink'}`;
      pre.textContent = message.content;
      bubble.appendChild(pre);
    } else {
      const text = document.createElement('p');
      text.className = 'whitespace-pre-wrap break-words';
      text.textContent = message.content;
      bubble.appendChild(text);
    }

    const time = document.createElement('p');
    time.className = `mt-1 px-1 text-[9.5px] text-mist ${mine ? 'text-right' : ''}`;
    time.textContent = formatTime(message.created_at);

    column.appendChild(bubble);
    column.appendChild(time);
    row.appendChild(column);
    messagesEl.appendChild(row);
    scrollToBottom();
  }

  function updateMembers(payload) {
    if (!payload || Number(payload.roomId) !== Number(roomId)) return;
    if (memberCountEl && Number.isFinite(Number(payload.count)) && Number(payload.capacity) > 0) {
      memberCountEl.textContent = `${payload.count}/${payload.capacity} anggota`;
    }
  }

  function setEnded() {
    ended = true;

    if (endedBanner) endedBanner.classList.remove('hidden');
    if (composer) composer.classList.add('hidden');
    if (endedNote) endedNote.classList.remove('hidden');
    if (endButton) {
      endButton.disabled = true;
    }
    if (typingEl) typingEl.classList.add('hidden');
  }

  function autoGrow() {
    if (!input) return;
    input.style.height = 'auto';
    input.style.height = `${Math.min(input.scrollHeight, 128)}px`;
  }

  function sendMessage() {
    if (!input || ended || sending) return;

    const content = input.value.trim();
    if (!content) return;

    const messageType = snippetToggle?.checked ? 'snippet' : 'text';
    const original = input.value;

    const restore = (message) => {
      input.value = original;
      autoGrow();
      input.focus();
      window.Ocean.toast(message, { type: 'error' });
    };

    sending = true;
    if (sendButton) {
      sendButton.disabled = true;
      sendButton.setAttribute('aria-busy', 'true');
    }

    input.value = '';
    autoGrow();

    if (socket && socket.connected) {
      socket.emit('chat:typing', { roomId, typing: false });
    }

    const finish = () => {
      sending = false;
      if (sendButton) {
        sendButton.disabled = false;
        sendButton.removeAttribute('aria-busy');
      }
    };

    if (socket && socket.connected) {
      let settled = false;

      const settle = () => {
        if (settled) return false;
        settled = true;
        finish();
        return true;
      };

      socket.emit('chat:send', { roomId, content, messageType }, (result) => {
        if (!settle()) return;

        if (!result || result.ok === false) {
          restore(result?.error || 'Pesan gagal dikirim.');
          return;
        }

        if (result.message) appendMessage(result.message);
        if (snippetToggle) snippetToggle.checked = false;
        input.focus();
      });

      // Jangan biarkan tombol terkunci jika ack tidak pernah datang.
      window.setTimeout(() => settle(), 8000);
      return;
    }

    window.Ocean.csrfFetch(`/api/rooms/${roomId}/messages`, {
      method: 'POST',
      body: JSON.stringify({ content, messageType }),
    })
      .then((payload) => {
        if (payload?.message) appendMessage(payload.message);
        if (snippetToggle) snippetToggle.checked = false;
        input.focus();
      })
      .catch((error) => restore(error.message))
      .finally(finish);
  }

  composer?.addEventListener('submit', (event) => {
    event.preventDefault();
    sendMessage();
  });

  input?.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      sendMessage();
    }
  });

  input?.addEventListener('input', () => {
    autoGrow();

    if (!socket || !socket.connected) return;

    socket.emit('chat:typing', { roomId, typing: true });
    window.clearTimeout(typingTimer);
    typingTimer = window.setTimeout(() => {
      socket.emit('chat:typing', { roomId, typing: false });
    }, 1400);
  });

  document.querySelectorAll('[data-quick-prompt]').forEach((button) => {
    button.addEventListener('click', () => {
      if (!input || ended) return;
      input.value = button.dataset.quickPrompt;
      input.focus();
      autoGrow();
    });
  });

  endButton?.addEventListener('click', async () => {
    if (ended) return;

    const confirmed = await window.Ocean.confirm({
      title: 'Selesaikan sesi belajar?',
      message: 'Percakapan akan ditutup untuk semua peserta, tetapi riwayat chat tetap tersimpan.',
      confirmLabel: 'Selesaikan sesi',
      cancelLabel: 'Lanjut belajar',
      tone: 'danger',
    });

    if (!confirmed) return;

    endButton.disabled = true;

    if (socket && socket.connected) {
      socket.emit('room:end', { roomId });
      return;
    }

    try {
      const payload = await window.Ocean.csrfFetch(`/api/rooms/${roomId}/end`, { method: 'POST' });
      window.location.href = payload.redirectTo || '/sessions';
    } catch (error) {
      window.Ocean.toast(error.message, { type: 'error' });
      endButton.disabled = false;
    }
  });

  if (socket) {
    socket.emit('room:join', { roomId });

    socket.on('chat:new', (message) => {
      if (typingEl) typingEl.classList.add('hidden');
      appendMessage(message);
    });

    socket.on('chat:error', (payload) => {
      window.Ocean.toast(payload?.error || 'Pesan gagal dikirim.', { type: 'error' });
    });

    socket.on('room:error', (payload) => {
      window.Ocean.toast(payload?.error || 'Terjadi kesalahan pada ruang.', { type: 'error' });
    });

    socket.on('room:members', updateMembers);

    socket.on('chat:typing', (payload) => {
      if (!typingEl || Number(payload?.userId) === currentUserId) return;

      if (payload.typing) {
        const name = participantNames.get(Number(payload.userId)) || room.partnerName || 'Partner';
        typingEl.textContent = `${name} sedang menulis...`;
        typingEl.classList.remove('hidden');
        window.clearTimeout(partnerTypingTimer);
        partnerTypingTimer = window.setTimeout(() => typingEl.classList.add('hidden'), 2500);
      } else {
        typingEl.classList.add('hidden');
      }
    });

    socket.on('room:ended', () => {
      setEnded();
      window.Ocean.toast('Sesi belajar telah diselesaikan.', { type: 'info' });
    });
  }

  function openCheat() {
    if (!cheatDrawer) return;
    cheatDrawer.classList.remove('hidden');
    cheatDrawer.setAttribute('aria-hidden', 'false');
    document.body.classList.add('overflow-hidden');
  }

  function closeCheat() {
    if (!cheatDrawer) return;
    cheatDrawer.classList.add('hidden');
    cheatDrawer.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('overflow-hidden');
  }

  cheatOpen?.addEventListener('click', openCheat);
  cheatClose?.addEventListener('click', closeCheat);
  cheatBackdrop?.addEventListener('click', closeCheat);

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeCheat();
  });

  if (input) autoGrow();
  scrollToBottom();
}