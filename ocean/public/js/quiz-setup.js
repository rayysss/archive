const form = document.getElementById('quiz-setup-form');

if (form) {
  const materialId = Number(form.dataset.materialId);
  const errorBox = form.querySelector('[data-quiz-error]');
  const submitButton = form.querySelector('[data-submit]');
  const submitLabel = form.querySelector('[data-submit-label]');

  function setError(message) {
    if (!errorBox) return;
    errorBox.textContent = message || '';
    errorBox.classList.toggle('hidden', !message);
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    setError('');

    const skillLevel = form.querySelector('input[name="skillLevel"]:checked')?.value;
    const questionType = form.querySelector('input[name="questionType"]:checked')?.value;
    const count = Number(form.querySelector('input[name="count"]:checked')?.value || 0);
    const goal = String(form.elements.goal.value || '').trim().slice(0, 240);

    if (!skillLevel || !questionType || !count) {
      setError('Lengkapi level, jenis soal, dan jumlah soal.');
      return;
    }

    submitButton.disabled = true;
    submitButton.classList.add('opacity-80');
    if (submitLabel) submitLabel.textContent = 'Menyusun soal...';

    try {
      const payload = await window.Ocean.csrfFetch('/api/quiz/generate', {
        method: 'POST',
        body: JSON.stringify({ materialId, skillLevel, questionType, goal, count }),
      });

      if (payload.source === 'local') {
        window.Ocean.toast('Kuis disusun dengan generator lokal yang tetap adaptif.', { type: 'info' });
      }

      window.location.href = payload.redirectTo || `/quiz/session/${payload.sessionId}`;
    } catch (error) {
      setError(error.message);
      submitButton.disabled = false;
      submitButton.classList.remove('opacity-80');
      if (submitLabel) submitLabel.textContent = 'Buat kuis';
    }
  });
}