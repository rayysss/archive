const TOKEN_PATTERN = /^\d{6}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const roleTabs = Array.from(document.querySelectorAll('[data-role-tab]'));

function activateRole(role, options = {}) {
  for (const tab of roleTabs) {
    const isActive = tab.dataset.roleTab === role;
    tab.setAttribute('aria-selected', String(isActive));
    tab.classList.toggle('bg-surface', isActive);
    tab.classList.toggle('text-ink', isActive);
    tab.classList.toggle('shadow-card', isActive);
    tab.classList.toggle('text-slate', !isActive);

    const panel = document.getElementById(tab.getAttribute('aria-controls'));
    if (panel) panel.classList.toggle('hidden', !isActive);
  }

  if (options.updateUrl !== false) {
    const url = new URL(window.location.href);

    if (role === 'admin') url.searchParams.set('role', 'admin');
    else url.searchParams.delete('role');

    window.history.replaceState({}, '', url);
  }
}

if (roleTabs.length) {
  roleTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      activateRole(tab.dataset.roleTab);

      if (tab.dataset.roleTab === 'admin') {
        document.getElementById('welcome-admin-password')?.focus();
      } else {
        document.getElementById('login-name')?.focus();
      }
    });
  });
}

let academic = { prodi: [] };

try {
  const node = document.getElementById('academic-data');
  if (node) academic = JSON.parse(node.textContent);
} catch {
  academic = { prodi: [] };
}

const prodiNames = new Set((academic.prodi || []).map((prodi) => prodi.name));

function setError(form, message) {
  const box = form.querySelector('[data-auth-error]');
  if (!box) return;

  box.textContent = message || '';
  box.classList.toggle('hidden', !message);
}

function setBusy(form, busy, label) {
  const button = form.querySelector('button[type="submit"]');
  if (!button) return;

  if (busy) {
    button.dataset.idleLabel = button.textContent.trim();
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
    if (label) button.textContent = label;
  } else {
    button.disabled = false;
    button.removeAttribute('aria-busy');
    if (button.dataset.idleLabel) {
      button.textContent = button.dataset.idleLabel;
      delete button.dataset.idleLabel;
    }
  }
}

function readFields(form) {
  return {
    name: String(form.elements.name?.value || '').trim().replace(/\s+/g, ' '),
    major: String(form.elements.major?.value || ''),
    semester: Number(form.elements.semester?.value || 0),
    token: String(form.elements.token?.value || '').trim(),
    email: String(form.elements.email?.value || '').trim(),
    tokenConfirm: String(form.elements.tokenConfirm?.value || '').trim(),
  };
}

function validateBase(form, data) {
  if (data.name.length < 2) {
    setError(form, 'Tulis nama minimal 2 karakter.');
    form.elements.name?.focus();
    return false;
  }

  if (!data.major || !prodiNames.has(data.major)) {
    setError(form, 'Pilih program studi: Informatika atau Sistem Informasi.');
    form.elements.major?.focus();
    return false;
  }

  if (!Number.isInteger(data.semester) || data.semester < 1 || data.semester > 7) {
    setError(form, 'Pilih semester saat ini antara 1 sampai 7.');
    form.elements.semester?.focus();
    return false;
  }

  return true;
}

async function submitAuth(form, endpoint) {
  if (!form) return;

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    setError(form, '');

    const data = readFields(form);
    const isRegister = form.dataset.authForm === 'register';

    if (!validateBase(form, data)) return;

    if (!TOKEN_PATTERN.test(data.token)) {
      setError(form, 'Token masuk harus tepat 6 digit angka.');
      form.elements.token?.focus();
      return;
    }

    if (isRegister) {
      if (!EMAIL_PATTERN.test(data.email)) {
        setError(form, 'Masukkan alamat email yang valid untuk reset token.');
        form.elements.email?.focus();
        return;
      }

      if (data.tokenConfirm !== data.token) {
        setError(form, 'Konfirmasi token tidak sama.');
        form.elements.tokenConfirm?.focus();
        return;
      }
    }

    setBusy(form, true, isRegister ? 'Membuat akun...' : 'Memeriksa token...');

    try {
      const payload = await window.Ocean.csrfFetch(endpoint, {
        method: 'POST',
        body: JSON.stringify(data),
      });

      window.location.assign(payload.redirectTo || '/menu');
    } catch (error) {
      setError(form, error.message);
      setBusy(form, false);
      form.elements.token?.focus();
      form.elements.token?.select();
    }
  });
}

submitAuth(document.getElementById('login-form'), '/api/login');
submitAuth(document.getElementById('register-form'), '/api/register');

// --- Saran nama pada formulir login ---------------------------------------

const loginForm = document.getElementById('login-form');
const nameInput = loginForm?.querySelector('[data-identity-name]');
const majorSelect = loginForm?.querySelector('select[name="major"]');
const semesterSelect = loginForm?.querySelector('select[name="semester"]');
const suggestionList = loginForm?.querySelector('[data-identity-suggestions]');
const nameHint = loginForm?.querySelector('[data-identity-hint]');

const suggestionState = {
  items: [],
  activeIndex: -1,
  controller: null,
  timer: 0,
};

function closeSuggestions() {
  if (!suggestionList) return;
  suggestionList.classList.add('hidden');
  suggestionList.innerHTML = '';
  suggestionState.items = [];
  suggestionState.activeIndex = -1;
  nameInput?.setAttribute('aria-expanded', 'false');
}

function highlightSuggestion(index) {
  if (!suggestionList) return;

  const options = Array.from(suggestionList.querySelectorAll('[role="option"]'));
  suggestionState.activeIndex = index;

  options.forEach((option, optionIndex) => {
    const isActive = optionIndex === index;
    option.classList.toggle('bg-canvas', isActive);
    option.setAttribute('aria-selected', String(isActive));
  });

  if (index >= 0 && options[index]) {
    nameInput?.setAttribute('aria-activedescendant', options[index].id);
  } else {
    nameInput?.removeAttribute('aria-activedescendant');
  }
}

function applySuggestion(suggestion) {
  if (!loginForm) return;

  nameInput.value = suggestion.name;

  if (prodiNames.has(suggestion.major)) {
    majorSelect.value = suggestion.major;
  }

  if (suggestion.semester >= 1 && suggestion.semester <= 7) {
    semesterSelect.value = String(suggestion.semester);
  }

  closeSuggestions();
  setError(loginForm, '');
  loginForm.elements.token?.focus();
}

function renderSuggestions(items) {
  if (!suggestionList || !nameInput) return;

  suggestionState.items = items;
  suggestionState.activeIndex = -1;
  suggestionList.innerHTML = '';

  if (items.length === 0) {
    closeSuggestions();
    return;
  }

  items.forEach((item, index) => {
    const option = document.createElement('li');
    option.id = `identity-suggestion-${index}`;
    option.setAttribute('role', 'option');
    option.setAttribute('aria-selected', 'false');
    option.className = 'cursor-pointer px-3 py-2 text-left transition';

    const name = document.createElement('span');
    name.className = 'block text-[13px] font-semibold text-ink';
    name.textContent = item.name;

    const detail = document.createElement('span');
    detail.className = 'mt-0.5 block text-[11.5px] text-slate';
    detail.textContent = `${item.major} · Semester ${item.semester}`;

    option.append(name, detail);

    option.addEventListener('mousedown', (event) => {
      event.preventDefault();
      applySuggestion(item);
    });

    option.addEventListener('mouseenter', () => highlightSuggestion(index));

    suggestionList.appendChild(option);
  });

  suggestionList.classList.remove('hidden');
  nameInput.setAttribute('aria-expanded', 'true');
}

async function fetchSuggestions(term) {
  suggestionState.controller?.abort();
  const controller = new AbortController();
  suggestionState.controller = controller;

  try {
    const response = await fetch(`/api/identity/suggest?q=${encodeURIComponent(term)}`, {
      credentials: 'same-origin',
      headers: { accept: 'application/json' },
      signal: controller.signal,
    });

    if (!response.ok) throw new Error('Gagal memuat saran.');

    const payload = await response.json();
    const items = Array.isArray(payload?.suggestions) ? payload.suggestions : [];

    if (items.length === 0) {
      closeSuggestions();
      if (nameHint) {
        nameHint.textContent = 'Nama tidak ditemukan. Daftar dulu bila belum punya akun.';
        nameHint.classList.remove('hidden');
      }
      return;
    }

    nameHint?.classList.add('hidden');
    renderSuggestions(items);
  } catch (error) {
    if (error.name === 'AbortError') return;
    closeSuggestions();
  }
}

nameInput?.addEventListener('input', () => {
  const term = nameInput.value.trim();

  setError(loginForm, '');
  window.clearTimeout(suggestionState.timer);

  if (term.length < 3) {
    closeSuggestions();
    nameHint?.classList.add('hidden');
    return;
  }

  suggestionState.timer = window.setTimeout(() => fetchSuggestions(term), 300);
});

nameInput?.addEventListener('keydown', (event) => {
  if (!suggestionList || suggestionList.classList.contains('hidden')) {
    if (event.key === 'ArrowDown' && suggestionState.items.length > 0) {
      event.preventDefault();
      highlightSuggestion(0);
    }
    return;
  }

  const total = suggestionState.items.length;

  if (event.key === 'ArrowDown') {
    event.preventDefault();
    highlightSuggestion((suggestionState.activeIndex + 1) % total);
  } else if (event.key === 'ArrowUp') {
    event.preventDefault();
    highlightSuggestion((suggestionState.activeIndex - 1 + total) % total);
  } else if (event.key === 'Enter') {
    if (suggestionState.activeIndex >= 0) {
      event.preventDefault();
      applySuggestion(suggestionState.items[suggestionState.activeIndex]);
    }
  } else if (event.key === 'Escape') {
    closeSuggestions();
  }
});

nameInput?.addEventListener('blur', () => {
  window.setTimeout(closeSuggestions, 120);
});