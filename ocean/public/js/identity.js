const form = document.getElementById('identity-form');

if (form) {
  const facultySelect = document.getElementById('faculty');
  const majorSelect = document.getElementById('major');
  const majorHint = document.querySelector('[data-major-hint]');
  const errorBox = document.querySelector('[data-identity-error]');
  const submitButton = form.querySelector('button[type="submit"]');

  let academic = { faculties: [] };

  try {
    const node = document.getElementById('academic-data');
    if (node) academic = JSON.parse(node.textContent);
  } catch {
    academic = { faculties: [] };
  }

  const faculties = new Map(academic.faculties.map((entry) => [entry.name, entry.majors]));

  function setError(message) {
    if (!errorBox) return;
    errorBox.textContent = message || '';
    errorBox.classList.toggle('hidden', !message);
  }

  function populateMajors() {
    const majors = faculties.get(facultySelect.value) || [];

    majorSelect.innerHTML = '';

    if (majors.length === 0) {
      const option = document.createElement('option');
      option.value = '';
      option.textContent = 'Pilih fakultas dulu';
      option.selected = true;
      option.disabled = true;
      majorSelect.appendChild(option);
      majorSelect.disabled = true;
      if (majorHint) majorHint.textContent = 'Pilihan prodi menyesuaikan fakultas.';
      return;
    }

    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = 'Pilih program studi';
    placeholder.selected = true;
    placeholder.disabled = true;
    majorSelect.appendChild(placeholder);

    for (const major of majors) {
      const option = document.createElement('option');
      option.value = major;
      option.textContent = major;
      majorSelect.appendChild(option);
    }

    majorSelect.disabled = false;
    if (majorHint) majorHint.textContent = `${majors.length} prodi tersedia di fakultas ini.`;
  }

  facultySelect.addEventListener('change', () => {
    setError('');
    populateMajors();
    majorSelect.focus();
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    setError('');

    const name = String(form.elements.name.value || '').trim();
    const faculty = facultySelect.value;
    const major = majorSelect.value;
    const semester = Number(form.querySelector('input[name="semester"]:checked')?.value || 0);

    if (name.length < 2) {
      setError('Tulis nama minimal 2 karakter.');
      form.elements.name.focus();
      return;
    }
    if (!faculty) {
      setError('Pilih fakultas terlebih dahulu.');
      facultySelect.focus();
      return;
    }
    if (!major) {
      setError('Pilih program studi.');
      majorSelect.focus();
      return;
    }
    if (!semester) {
      setError('Pilih semester saat ini (1–7).');
      return;
    }

    submitButton.disabled = true;
    const original = submitButton.innerHTML;
    submitButton.textContent = 'Menyiapkan menu...';

    try {
      const payload = await window.Ocean.csrfFetch('/api/identity', {
        method: 'POST',
        body: JSON.stringify({ name, faculty, major, semester }),
      });
      window.location.href = payload.redirectTo || '/menu';
    } catch (error) {
      setError(error.message);
      submitButton.disabled = false;
      submitButton.innerHTML = original;
    }
  });
}