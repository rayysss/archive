const form = document.getElementById('materials-filter');

if (form) {
  const majorSelect = document.getElementById('filter-major');
  const semesterSelect = document.getElementById('filter-semester');
  const courseSelect = document.getElementById('filter-course');
  const courseHint = document.querySelector('[data-course-hint]');
  const resetButton = document.querySelector('[data-reset-filter]');
  const courseOptions = Array.from(courseSelect.options).filter((option) => option.value !== '');

  function syncCourses() {
    const major = majorSelect.value;
    const semester = Number(semesterSelect.value) || 0;
    let visible = 0;

    for (const option of courseOptions) {
      const matches = (!major || option.dataset.major === major)
        && (!semester || Number(option.dataset.semester) === semester);

      option.hidden = !matches;
      option.disabled = !matches;

      if (matches) visible += 1;
    }

    if (courseSelect.selectedOptions[0]?.disabled) {
      courseSelect.value = '';
    }

    if (courseHint) {
      const hasFilter = Boolean(major || semester);
      courseHint.textContent = hasFilter
        ? `${visible} mata kuliah cocok dengan filter ini.`
        : `${courseOptions.length} mata kuliah tersedia.`;
      courseHint.classList.toggle('hidden', !hasFilter);
    }

    return visible;
  }

  function submitFilters() {
    if (typeof form.requestSubmit === 'function') {
      form.requestSubmit();
    } else {
      form.submit();
    }
  }

  for (const select of [majorSelect, semesterSelect, courseSelect]) {
    select.addEventListener('change', () => {
      syncCourses();
      submitFilters();
    });
  }

  resetButton?.addEventListener('click', () => {
    majorSelect.value = '';
    semesterSelect.value = '';
    syncCourses();
    window.location.href = '/materials';
  });

  syncCourses();
}