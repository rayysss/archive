const form = document.getElementById('materials-filter');

if (form) {
  const facultySelect = document.getElementById('filter-faculty');
  const majorSelect = document.getElementById('filter-major');
  const semesterSelect = document.getElementById('filter-semester');
  const courseSelect = document.getElementById('filter-course');
  const courseHint = document.querySelector('[data-course-hint]');
  const resetButton = document.querySelector('[data-reset-filter]');
  const courseOptions = Array.from(courseSelect.options).filter((option) => option.value !== '');

  const majorsByFaculty = new Map();
  const allMajors = new Set();

  for (const option of courseOptions) {
    const faculty = option.dataset.faculty || '';
    const major = option.dataset.major || '';
    if (!major) continue;
    allMajors.add(major);
    if (!majorsByFaculty.has(faculty)) majorsByFaculty.set(faculty, new Set());
    majorsByFaculty.get(faculty).add(major);
  }

  function rebuildMajors() {
    const selected = majorSelect.value;
    const faculty = facultySelect.value;
    const available = faculty
      ? Array.from(majorsByFaculty.get(faculty) || [])
      : Array.from(allMajors);

    majorSelect.innerHTML = '';

    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = faculty ? 'Semua prodi di fakultas ini' : 'Semua prodi';
    majorSelect.appendChild(placeholder);

    for (const major of available.sort()) {
      const option = document.createElement('option');
      option.value = major;
      option.textContent = major;
      majorSelect.appendChild(option);
    }

    majorSelect.value = available.includes(selected) ? selected : '';
  }

  function syncCourses() {
    const faculty = facultySelect.value;
    const major = majorSelect.value;
    const semester = Number(semesterSelect.value) || 0;
    let visible = 0;

    for (const option of courseOptions) {
      const matches = (!faculty || option.dataset.faculty === faculty)
        && (!major || option.dataset.major === major)
        && (!semester || Number(option.dataset.semester) === semester);

      option.hidden = !matches;
      option.disabled = !matches;

      if (matches) visible += 1;
    }

    if (courseSelect.selectedOptions[0]?.disabled) {
      courseSelect.value = '';
    }

    if (courseHint) {
      const hasFilter = Boolean(faculty || major || semester);
      courseHint.textContent = hasFilter
        ? `${visible} mata kuliah cocok dengan filter ini.`
        : `${courseOptions.length} mata kuliah tersedia.`;
      courseHint.classList.toggle('hidden', !hasFilter);
    }

    return visible;
  }

  function syncAll() {
    rebuildMajors();
    syncCourses();
  }

  function submitFilters() {
    if (typeof form.requestSubmit === 'function') {
      form.requestSubmit();
    } else {
      form.submit();
    }
  }

  for (const select of [facultySelect, majorSelect, semesterSelect, courseSelect]) {
    select.addEventListener('change', () => {
      syncAll();
      submitFilters();
    });
  }

  resetButton?.addEventListener('click', () => {
    facultySelect.value = '';
    semesterSelect.value = '';
    syncAll();
    window.location.href = '/materials';
  });

  syncAll();
}