function setBusy(button, busy) {
  if (!button) return;

  const label = button.querySelector('[data-submit-label]');
  const busyLabel = button.dataset.busyLabel;

  if (busy) {
    button.dataset.idleLabel = label ? label.textContent : button.textContent;
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');

    if (label && busyLabel) {
      label.textContent = busyLabel;
    }
  } else {
    button.disabled = false;
    button.removeAttribute('aria-busy');

    if (label && button.dataset.idleLabel) {
      label.textContent = button.dataset.idleLabel;
    }
  }
}

// Konfirmasi sebelum hapus, sekaligus mencegah klik ganda.
document.querySelectorAll('[data-confirm-form]').forEach((form) => {
  form.addEventListener('submit', (event) => {
    const message = form.dataset.confirm || 'Lanjutkan tindakan ini?';
    const button = form.querySelector('button[type="submit"]');

    if (button && button.disabled) {
      event.preventDefault();
      return;
    }

    if (!window.confirm(message)) {
      event.preventDefault();
      return;
    }

    setBusy(button, true);
  });
});

// Nonaktifkan tombol simpan saat form dikirim.
document.querySelectorAll('form[data-admin-form]').forEach((form) => {
  form.addEventListener('submit', () => {
    const button = form.querySelector('button[type="submit"]');

    if (button) {
      setBusy(button, true);
    }
  });
});

// Status tombol login.
const loginForm = document.querySelector('[data-admin-login]');

if (loginForm) {
  loginForm.addEventListener('submit', () => {
    const button = loginForm.querySelector('[data-submit]');
    setBusy(button, true);
  });
}

// Penghitung karakter untuk textarea panjang.
document.querySelectorAll('[data-counter-for]').forEach((counter) => {
  const field = document.getElementById(counter.dataset.counterFor);

  if (!field) return;

  const update = () => {
    counter.textContent = `${field.value.length.toLocaleString('id-ID')} karakter`;
  };

  update();
  field.addEventListener('input', update);
});