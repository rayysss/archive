const idDate = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

const idDateTime = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

const idTime = new Intl.DateTimeFormat('id-ID', {
  hour: '2-digit',
  minute: '2-digit',
});

function toDate(value) {
  if (!value) {
    return null;
  }

  if (value instanceof Date) {
    return value;
  }

  const normalized = String(value).includes('T') ? String(value) : String(value).replace(' ', 'T');
  const date = new Date(normalized);

  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDate(value) {
  const date = toDate(value);
  return date ? idDate.format(date) : '-';
}

export function formatDateTime(value) {
  const date = toDate(value);
  return date ? idDateTime.format(date) : '-';
}

export function formatTime(value) {
  const date = toDate(value);
  return date ? idTime.format(date) : '';
}

export function timeAgo(value) {
  const date = toDate(value);

  if (!date) {
    return '-';
  }

  const seconds = Math.round((Date.now() - date.getTime()) / 1000);

  if (seconds < 60) {
    return 'baru saja';
  }

  const minutes = Math.round(seconds / 60);
  if (minutes < 60) {
    return `${minutes} menit lalu`;
  }

  const hours = Math.round(minutes / 60);
  if (hours < 24) {
    return `${hours} jam lalu`;
  }

  const days = Math.round(hours / 24);
  if (days < 7) {
    return `${days} hari lalu`;
  }

  return formatDate(value);
}

export function initials(name) {
  const parts = String(name ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2);

  return parts.map((part) => part[0]?.toUpperCase() ?? '').join('') || 'OS';
}

export function greeting(date = new Date()) {
  const hour = date.getHours();

  if (hour < 11) {
    return 'Selamat pagi';
  }
  if (hour < 15) {
    return 'Selamat siang';
  }
  if (hour < 18) {
    return 'Selamat sore';
  }
  return 'Selamat malam';
}

export function statusLabel(status) {
  const labels = {
    searching: 'Mencari partner',
    offered: 'Ada tawaran',
    matched: 'Sudah match',
    cancelled: 'Dibatalkan',
    active: 'Aktif',
    ended: 'Selesai',
  };

  return labels[status] ?? status;
}

export function matchLabel(type) {
  return type === 'exact_material' ? 'Materi persis sama' : 'Tawaran diterima';
}

export function quizScoreTone(score) {
  if (score === null || score === undefined) {
    return 'muted';
  }
  if (score >= 80) {
    return 'good';
  }
  if (score >= 60) {
    return 'ok';
  }
  return 'low';
}

export function formatFileSize(bytes) {
  const value = Number(bytes);

  if (!Number.isFinite(value) || value <= 0) {
    return '';
  }

  if (value < 1024) {
    return `${value} B`;
  }

  if (value < 1024 * 1024) {
    return `${(value / 1024).toFixed(1).replace('.', ',')} KB`;
  }

  return `${(value / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}