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

// Konfirmasi sebelum tindakan destruktif, sekaligus mencegah klik ganda.
document.querySelectorAll('[data-confirm-form]').forEach((form) => {
  form.addEventListener('submit', async (event) => {
    const button = form.querySelector('button[type="submit"]');

    if (button && button.disabled) {
      event.preventDefault();
      return;
    }

    // Tahap kedua: formulir dikirim ulang setelah pengguna menyetujui.
    if (form.dataset.confirmed === 'true') {
      delete form.dataset.confirmed;
      setBusy(button, true);
      return;
    }

    event.preventDefault();

    const ask = window.Ocean?.confirm
      ? window.Ocean.confirm.bind(window.Ocean)
      : (options) => Promise.resolve(window.confirm(options.message || 'Lanjutkan tindakan ini?'));

    const confirmed = await ask({
      title: form.dataset.confirmTitle || 'Konfirmasi tindakan',
      message: form.dataset.confirm || 'Lanjutkan tindakan ini?',
      confirmLabel: form.dataset.confirmAccept || 'Lanjutkan',
      cancelLabel: 'Batal',
      tone: 'danger',
    });

    if (!confirmed) return;

    form.dataset.confirmed = 'true';

    if (typeof form.requestSubmit === 'function') {
      form.requestSubmit(button);
    } else {
      form.submit();
    }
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