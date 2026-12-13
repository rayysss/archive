const form = document.getElementById('guest-form');

form?.addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = form.querySelector('[data-submit]');
  const error = form.querySelector('[data-auth-error]');
  const label = button.querySelector('[data-submit-label]');
  const originalLabel = label.textContent;
  button.disabled = true;
  label.textContent = button.dataset.busyLabel || 'Menyiapkan...';
  error.classList.add('hidden');

  try {
    const result = await window.Ocean.csrfFetch('/api/guest', {
      method: 'POST',
      body: JSON.stringify({ name: form.elements.name.value }),
    });
    window.location.replace(result.redirectTo || '/menu');
  } catch (exception) {
    error.textContent = exception.message;
    error.classList.remove('hidden');
    button.disabled = false;
    label.textContent = originalLabel;
  }
});
