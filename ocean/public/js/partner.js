const form = document.getElementById('partner-form');

if (form) {
  const resultEl = document.querySelector('[data-result]');
  const searchArea = document.querySelector('[data-search-area]');
  const errorBox = form.querySelector('[data-partner-error]');
  const submitButton = form.querySelector('[data-submit]');
  const submitLabel = form.querySelector('[data-submit-label]');

  const majorSelect = document.getElementById('partner-major');
  const semesterSelect = document.getElementById('partner-semester');
  const courseSelect = document.getElementById('partner-course');
  const materialSelect = document.getElementById('partner-material');

  const courseOptions = Array.from(courseSelect.options).filter((option) => option.value !== '');
  const materialOptions = Array.from(materialSelect.options).filter((option) => option.value !== '');

  let requestId = null;

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function setError(message) {
    if (!errorBox) return;
    errorBox.textContent = message || '';
    errorBox.classList.toggle('hidden', !message);
  }

  function setBusy(busy, label) {
    submitButton.disabled = busy;
    submitButton.classList.toggle('opacity-80', busy);
    if (submitLabel) submitLabel.textContent = busy ? label : 'Cari partner sekarang';
  }

  function syncCourses() {
    const major = majorSelect.value;
    const semester = Number(semesterSelect.value) || 0;

    for (const option of courseOptions) {
      const matches = (!major || option.dataset.major === major)
        && (!semester || Number(option.dataset.semester) === semester);

      option.hidden = !matches;
      option.disabled = !matches;
    }

    if (courseSelect.selectedOptions[0]?.disabled) {
      courseSelect.value = '';
    }
  }

  function syncMaterials() {
    const courseId = courseSelect.value;
    const selected = materialSelect.value;

    for (const option of materialOptions) {
      const matches = !courseId || option.dataset.course === courseId;
      option.hidden = !matches;
      option.disabled = !matches;
    }

    materialSelect.value = courseId ? selected : '';

    if (materialSelect.selectedOptions[0]?.disabled) {
      materialSelect.value = '';
    }

    materialSelect.disabled = !courseId;
  }

  function syncAll() {
    syncCourses();
    syncMaterials();
  }

  majorSelect.addEventListener('change', () => {
    setError('');
    syncCourses();
    syncMaterials();
  });

  semesterSelect.addEventListener('change', () => {
    setError('');
    syncCourses();
    syncMaterials();
  });

  courseSelect.addEventListener('change', () => {
    setError('');
    const option = courseSelect.selectedOptions[0];

    if (option && option.value) {
      const major = option.dataset.major || '';

      if (major) majorSelect.value = major;
      if (option.dataset.semester) semesterSelect.value = option.dataset.semester;
    }

    syncCourses();
    syncMaterials();
    materialSelect.focus();
  });

  function initials(name) {
    return String(name || 'OS')
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('') || 'OS';
  }

  function showResult(html) {
    resultEl.innerHTML = html;
    resultEl.classList.remove('hidden');
    searchArea.classList.add('hidden');
    resultEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function bindResultActions() {
    resultEl.querySelectorAll('[data-accept]').forEach((button) => {
      button.addEventListener('click', async () => {
        const offerId = button.dataset.accept;
        button.disabled = true;
        const original = button.textContent;
        button.textContent = 'Membuka ruang...';

        try {
          const payload = await window.Ocean.csrfFetch(`/api/match/offer/${offerId}/accept`, {
            method: 'POST',
          });
          window.location.href = payload.redirectTo || `/room/${payload.roomId}`;
        } catch (error) {
          window.Ocean.toast(error.message, { type: 'error' });
          button.disabled = false;
          button.textContent = original;
        }
      });
    });

    resultEl.querySelectorAll('[data-more]').forEach((button) => {
      button.addEventListener('click', () => loadMore(button));
    });

    resultEl.querySelectorAll('[data-join]').forEach((button) => {
      button.addEventListener('click', async () => {
        button.disabled = true;
        const original = button.textContent;
        button.textContent = 'Bergabung...';

        try {
          const payload = await window.Ocean.csrfFetch('/api/match/join', {
            method: 'POST',
            body: JSON.stringify({
              roomId: Number(button.dataset.join),
              requestId: Number(button.dataset.request),
            }),
          });
          window.location.href = payload.redirectTo || `/room/${payload.roomId}`;
        } catch (error) {
          window.Ocean.toast(error.message, { type: 'error' });
          button.disabled = false;
          button.textContent = original;
        }
      });
    });

    resultEl.querySelectorAll('[data-edit]').forEach((button) => {
      button.addEventListener('click', () => {
        resultEl.classList.add('hidden');
        searchArea.classList.remove('hidden');
        form.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });
  }

  function offerCard(offer) {
    return `
      <article class="card overflow-hidden border-coral/70">
        <div class="flex items-center justify-between gap-2 border-b border-coral/40 bg-coral-soft/60 px-5 py-2.5">
          <span class="badge-coral">Tawaran partner</span>
          <span class="text-[10px] font-semibold uppercase tracking-wide text-coral-hover">${offer.sameCourse ? 'Mata kuliah sama' : 'Prodi & semester sama'}</span>
        </div>
        <div class="p-5">
          <div class="flex items-start gap-3">
            <span class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-coral-soft text-sm font-bold text-coral-hover">${escapeHtml(initials(offer.name))}</span>
            <div class="min-w-0 flex-1">
              <p class="text-sm font-bold text-ink">${escapeHtml(offer.name)}</p>
              <p class="mt-0.5 text-[11.5px] text-slate">Semester ${escapeHtml(offer.semester)} · ${escapeHtml(offer.major)}</p>
            </div>
          </div>
          <div class="mt-3 grid gap-2 rounded-xl bg-canvas/70 px-3.5 py-3 text-[11.5px] text-slate sm:grid-cols-2">
            <p><span class="block text-[10px] font-semibold uppercase tracking-wide text-mist">Sedang dipelajari</span>${escapeHtml(offer.courseName || '-')}</p>
            <p><span class="block text-[10px] font-semibold uppercase tracking-wide text-mist">Materi</span>${escapeHtml(offer.materialTitle || 'Level mata kuliah')}</p>
          </div>
          <p class="mt-3 text-[12px] leading-relaxed text-slate">${escapeHtml(offer.reason)}</p>
          <button type="button" data-accept="${escapeHtml(offer.id)}" class="btn-coral mt-4 w-full">
            Terima &amp; mulai chat
            <svg viewBox="0 0 24 24" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
          </button>
        </div>
      </article>`;
  }

  function renderOffers(offers) {
    showResult(`
      <div class="animate-rise">
        <div class="flex flex-wrap items-end justify-between gap-3">
          <div>
            <span class="badge-coral">Prioritas 2 · Tawaran sebelum match</span>
            <h2 class="mt-2 text-xl font-extrabold tracking-tight text-ink">Belum ada materi yang persis sama.</h2>
            <p class="mt-1 max-w-xl text-sm leading-relaxed text-slate">Tetapi ada mahasiswa yang aktif dan relevan. Pilih satu untuk membuka ruang chat, atau minta rekomendasi lain.</p>
          </div>
          <div class="flex gap-2">
            <button type="button" data-more class="btn-outline text-xs">Cari lagi</button>
            <button type="button" data-edit class="btn-ghost text-xs">Ubah pencarian</button>
          </div>
        </div>
        <div class="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          ${offers.map(offerCard).join('')}
        </div>
        <p class="mt-4 text-[11px] leading-relaxed text-mist">Chat hanya terbuka setelah kamu menekan "Terima &amp; mulai chat". Semester kandidat tidak melampaui semestermu.</p>
      </div>
    `);

    bindResultActions();
  }

  function renderNone() {
    showResult(`
      <div class="card animate-rise px-6 py-10 text-center">
        <span class="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-aqua-soft text-action-hover">
          <svg viewBox="0 0 24 24" class="h-6 w-6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.2-3.2"/></svg>
        </span>
        <h2 class="mt-3 text-lg font-bold text-ink">Belum ada partner yang tersedia.</h2>
        <p class="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-slate">
          Permintaanmu tetap tersimpan. Coba cari lagi beberapa saat lagi, atau perluas ke mata kuliah lain di semester yang sama.
        </p>
        <div class="mt-5 flex flex-col justify-center gap-2 sm:flex-row">
          <button type="button" data-more class="btn-primary">Cari lagi</button>
          <button type="button" data-edit class="btn-outline">Ubah pencarian</button>
        </div>
      </div>
    `);

    bindResultActions();
  }

  function renderJoin(payload) {
    const topic = [payload.courseName, payload.materialTitle].filter(Boolean).map(escapeHtml).join(' · ');

    showResult(`
      <div class="card animate-rise overflow-hidden border-aqua/50">
        <div class="border-b border-aqua/30 bg-aqua-soft/60 px-6 py-5">
          <span class="badge-aqua">Grup siap bergabung</span>
          <h2 class="mt-2 text-xl font-extrabold tracking-tight text-ink">Ada grup aktif untuk topik ini.</h2>
          <p class="mt-1 text-xs leading-relaxed text-slate">${topic}</p>
        </div>
        <div class="flex flex-col gap-4 px-6 py-6 sm:flex-row sm:items-center sm:justify-between">
          <p class="text-sm font-bold text-ink">${escapeHtml(String(payload.memberCount))}/${escapeHtml(String(payload.capacity))} anggota</p>
          <div class="flex flex-col gap-2 sm:flex-row">
            <button type="button" data-join="${escapeHtml(payload.roomId)}" data-request="${escapeHtml(payload.requestId)}" class="btn-primary">Gabung room</button>
            <button type="button" data-edit class="btn-outline">Ubah pencarian</button>
          </div>
        </div>
      </div>
    `);

    bindResultActions();
  }

  function renderWaiting(payload) {
    showResult(`
      <div class="card animate-rise px-6 py-9 text-center">
        <span class="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-aqua-soft text-action-hover">
          <svg viewBox="0 0 24 24" class="h-6 w-6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
        </span>
        <h2 class="mt-3 text-lg font-bold text-ink">Menunggu anggota grup.</h2>
        <p class="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-slate">
          ${escapeHtml(String(payload.waitingCount))} dari ${escapeHtml(String(payload.required))} anggota siap.
          Ruang terbuka otomatis saat kuorum terpenuhi, dan kamu akan menerima notifikasi.
        </p>
        <div class="mt-5 flex justify-center">
          <button type="button" data-edit class="btn-outline">Ubah pencarian</button>
        </div>
      </div>
    `);

    bindResultActions();
  }

  async function loadMore(button) {
    if (!requestId) return;
    button.disabled = true;
    const original = button.textContent;
    button.textContent = 'Mencari...';

    try {
      const payload = await window.Ocean.csrfFetch(`/api/match/${requestId}/more`, {
        method: 'POST',
      });

      if (payload.status === 'offered' && payload.offers.length) {
        renderOffers(payload.offers);
      } else {
        renderNone();
      }
    } catch (error) {
      window.Ocean.toast(error.message, { type: 'error' });
      button.disabled = false;
      button.textContent = original;
    }
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    setError('');

    const major = majorSelect.value;
    const semester = Number(semesterSelect.value) || 0;
    const courseId = Number(courseSelect.value) || 0;
    const materialId = Number(materialSelect.value) || null;
    const groupSize = Number(form.querySelector('input[name="groupSize"]:checked')?.value || 2);

    if (!major) {
      setError('Pilih program studi: Informatika atau Sistem Informasi.');
      majorSelect.focus();
      return;
    }
    if (!semester) {
      setError('Pilih semester.');
      semesterSelect.focus();
      return;
    }
    if (!courseId) {
      setError('Pilih mata kuliah yang ingin dibahas.');
      courseSelect.focus();
      return;
    }

    setBusy(true, 'Mencari partner...');

    try {
      const payload = await window.Ocean.csrfFetch('/api/match/search', {
        method: 'POST',
        body: JSON.stringify({ courseId, materialId, semester, groupSize }),
      });

      if (payload.status === 'matched') {
        const partner = payload.partner || {};
        const participants = Array.isArray(payload.participants) ? payload.participants : [];
        const isGroup = Number(payload.groupSize) >= 3 && participants.length > 0;

        const people = isGroup
          ? `<ul class="mt-2 grid gap-1 text-[11.5px] text-slate sm:grid-cols-2">${participants.map((participant) => `<li>${escapeHtml(participant.name)}</li>`).join('')}</ul>`
          : `<p class="mt-0.5 text-[11.5px] text-slate">Semester ${escapeHtml(partner.semester || '-')} · ${escapeHtml(partner.materialTitle || '')}</p>`;

        showResult(`
          <div class="card animate-rise overflow-hidden border-aqua/50">
            <div class="border-b border-aqua/30 bg-aqua-soft/60 px-6 py-5">
              <span class="badge-aqua">${isGroup ? 'Grup terbentuk' : 'Match ditemukan'}</span>
              <h2 class="mt-2 text-xl font-extrabold tracking-tight text-ink">${isGroup ? 'Grup belajar siap dimulai.' : 'Kalian mempelajari materi yang sama.'}</h2>
            </div>
            <div class="flex flex-col gap-4 px-6 py-6 sm:flex-row sm:items-center sm:justify-between">
              <div class="min-w-0">
                <p class="text-sm font-bold text-ink">${isGroup ? `${escapeHtml(String(participants.length))}/${escapeHtml(String(payload.groupSize))} anggota` : escapeHtml(partner.name || 'Partner')}</p>
                ${people}
                <p class="mt-1 text-[11px] text-mist">${escapeHtml(payload.courseName || partner.courseName || '')}</p>
              </div>
              <div class="flex items-center gap-2 text-[11.5px] font-semibold text-action-hover">
                <span class="h-2 w-2 animate-pulse rounded-full bg-aqua"></span>
                Membuka ruang chat...
              </div>
            </div>
          </div>
        `);

        window.setTimeout(() => {
          window.location.href = payload.redirectTo || `/room/${payload.roomId}`;
        }, 1400);
        return;
      }

      requestId = payload.requestId;

      if (payload.status === 'join') {
        renderJoin(payload);
      } else if (payload.status === 'waiting') {
        renderWaiting(payload);
      } else if (payload.status === 'offered' && payload.offers?.length) {
        renderOffers(payload.offers);
      } else {
        renderNone();
      }
    } catch (error) {
      setError(error.message);
      window.Ocean.toast(error.message, { type: 'error' });
    } finally {
      setBusy(false);
    }
  });

  syncAll();
}