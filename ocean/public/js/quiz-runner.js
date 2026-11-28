const dataNode = document.getElementById('quiz-data');

if (dataNode) {
  const data = JSON.parse(dataNode.textContent);
  const sessionId = data.sessionId;
  const total = data.total;
  const answered = new Set((data.answeredIndexes || []).map(Number));

  const promptEl = document.querySelector('[data-question-prompt]');
  const indexEl = document.querySelector('[data-question-index]');
  const typeEl = document.querySelector('[data-question-type]');
  const optionsEl = document.querySelector('[data-options]');
  const feedbackEl = document.querySelector('[data-feedback]');
  const hintEl = document.querySelector('[data-hint]');
  const nextButton = document.querySelector('[data-next]');
  const nextLabel = document.querySelector('[data-next-label]');
  const progressLabel = document.querySelector('[data-progress-label]');
  const progressBar = document.querySelector('[data-progress-bar]');

  let current = data.questions.findIndex((question) => !answered.has(question.index));
  let busy = false;

  const baseOptionClass = 'group flex w-full items-start gap-3 rounded-xl border border-line bg-surface px-4 py-3 text-left text-[13px] leading-relaxed text-slate transition hover:border-aqua hover:bg-aqua-soft/40 disabled:cursor-default';
  const letterClass = 'mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-canvas text-[11px] font-bold text-ink';

  function updateProgress() {
    if (progressLabel) progressLabel.textContent = `${answered.size}/${total} terjawab`;
    if (progressBar) progressBar.style.width = `${total ? Math.round((answered.size / total) * 100) : 0}%`;
  }

  function clearFeedback() {
    if (!feedbackEl) return;
    feedbackEl.className = 'mt-5 hidden rounded-xl border px-4 py-3.5 text-[12.5px] leading-relaxed';
    feedbackEl.innerHTML = '';
  }

  function showFeedback(feedback) {
    if (!feedbackEl) return;

    const correct = feedback.correct;
    feedbackEl.className = `mt-5 rounded-xl border px-4 py-3.5 text-[12.5px] leading-relaxed ${
      correct
        ? 'border-aqua/50 bg-aqua-soft text-action-hover'
        : 'border-coral bg-coral-soft text-coral-hover'
    }`;

    const head = document.createElement('p');
    head.className = 'font-bold';
    head.textContent = correct
      ? 'Benar! Pemahamanmu tepat.'
      : `Belum tepat. Kunci jawaban: ${feedback.correctAnswer}.`;
    feedbackEl.appendChild(head);

    const body = document.createElement('p');
    body.className = 'mt-1.5 text-slate';
    body.textContent = feedback.explanation || '';
    feedbackEl.appendChild(body);

    if (!correct) {
      const review = document.createElement('p');
      review.className = 'mt-2 text-[11px] font-semibold';
      review.textContent = `Baca ulang bagian: ${feedback.reviewSection || 'Ringkasan materi'}`;
      feedbackEl.appendChild(review);
    }
  }

  function paintCorrectOptions(choice, correctAnswer) {
    optionsEl.querySelectorAll('button[data-option]').forEach((button) => {
      button.disabled = true;
      const key = button.dataset.option;

      if (key === correctAnswer) {
        button.className = `${baseOptionClass} border-action bg-aqua-soft disabled:opacity-100`;
        button.querySelector('span')?.classList.add('bg-white');
      } else if (key === choice) {
        button.className = `${baseOptionClass} border-[#C14226] bg-coral-soft disabled:opacity-100`;
        button.querySelector('span')?.classList.add('bg-white');
      } else {
        button.classList.add('opacity-60');
      }
    });
  }

  async function submitAnswer(index, choice, clickedButton) {
    if (busy || answered.has(index)) return;
    busy = true;

    optionsEl.querySelectorAll('button[data-option]').forEach((button) => {
      button.disabled = true;
    });
    clickedButton.classList.add('border-aqua', 'bg-aqua-soft/40');

    try {
      const payload = await window.Ocean.csrfFetch(`/api/quiz/${sessionId}/answer`, {
        method: 'POST',
        body: JSON.stringify({ index, choice }),
      });

      answered.add(index);
      updateProgress();
      paintCorrectOptions(choice, payload.feedback.correctAnswer);
      showFeedback(payload.feedback);

      if (hintEl) hintEl.classList.add('hidden');
      if (nextButton) {
        nextButton.classList.remove('hidden');
        nextLabel.textContent = answered.size >= total ? 'Lihat hasil' : 'Lanjut';
      }
    } catch (error) {
      window.Ocean.toast(error.message, { type: 'error' });
      optionsEl.querySelectorAll('button[data-option]').forEach((button) => {
        button.disabled = false;
      });
      clickedButton.classList.remove('border-aqua', 'bg-aqua-soft/40');
    } finally {
      busy = false;
    }
  }

  function renderQuestion(index) {
    const question = data.questions[index];
    if (!question) {
      finish();
      return;
    }

    current = index;

    if (indexEl) indexEl.textContent = `Soal ${index + 1} dari ${total}`;
    if (typeEl) {
      typeEl.textContent = question.type === 'case' ? 'Studi kasus' : 'Konseptual';
      typeEl.classList.remove('hidden');
    }
    if (promptEl) promptEl.textContent = question.prompt;

    clearFeedback();
    if (hintEl) hintEl.classList.remove('hidden');
    if (nextButton) nextButton.classList.add('hidden');

    optionsEl.innerHTML = '';

    for (const option of question.options) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.option = option.key;
      button.className = baseOptionClass;

      const letter = document.createElement('span');
      letter.className = letterClass;
      letter.textContent = option.key;

      const text = document.createElement('span');
      text.className = 'min-w-0 flex-1';
      text.textContent = option.text;

      button.appendChild(letter);
      button.appendChild(text);
      button.addEventListener('click', () => submitAnswer(index, option.key, button));

      optionsEl.appendChild(button);
    }

    updateProgress();
  }

  async function finish() {
    if (busy) return;
    busy = true;

    if (nextButton) {
      nextButton.disabled = true;
      nextLabel.textContent = 'Menghitung hasil...';
    }

    try {
      const payload = await window.Ocean.csrfFetch(`/api/quiz/${sessionId}/finish`, {
        method: 'POST',
      });
      window.location.href = payload.redirectTo || `/quiz/result/${sessionId}`;
    } catch (error) {
      window.Ocean.toast(error.message, { type: 'error' });
      if (nextButton) {
        nextButton.disabled = false;
        nextLabel.textContent = 'Lihat hasil';
      }
      busy = false;
    }
  }

  function showCompleted() {
    if (promptEl) promptEl.textContent = 'Semua soal sudah kamu jawab.';
    if (indexEl) indexEl.textContent = `Selesai · ${total} soal`;
    if (optionsEl) optionsEl.innerHTML = '';
    if (typeEl) typeEl.classList.add('hidden');
    clearFeedback();
    if (hintEl) hintEl.textContent = 'Lihat hasil untuk membaca pembahasan dan rekomendasi belajar.';
    if (nextButton) {
      nextButton.classList.remove('hidden');
      nextLabel.textContent = 'Lihat hasil';
    }
  }

  nextButton?.addEventListener('click', () => {
    if (answered.size >= total) {
      finish();
      return;
    }

    for (let offset = 1; offset <= total; offset += 1) {
      const candidate = (current + offset) % total;
      if (!answered.has(candidate)) {
        renderQuestion(candidate);
        return;
      }
    }

    showCompleted();
  });

  document.addEventListener('keydown', (event) => {
    if (busy || answered.has(current)) return;
    const index = Number(event.key) - 1;
    const question = data.questions[current];
    if (!question) return;
    if (index >= 0 && index < question.options.length) {
      const button = optionsEl.querySelectorAll('button[data-option]')[index];
      button?.click();
    }
  });

  if (answered.size >= total) {
    showCompleted();
  } else {
    renderQuestion(current === -1 ? 0 : current);
  }
}