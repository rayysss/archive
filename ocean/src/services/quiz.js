import { config } from '../config/index.js';
import { logger } from '../utils/logger.js';

const STOPWORDS = new Set([
  'yang', 'dan', 'di', 'ke', 'dari', 'untuk', 'dengan', 'pada', 'ini', 'itu', 'saya', 'aku',
  'ingin', 'mau', 'fokus', 'latih', 'soal', 'materi', 'belajar', 'tentang', 'agar', 'bisa',
  'lebih', 'dalam', 'atau', 'juga', 'the', 'and', 'of', 'to', 'in', 'a', 'for', 'with', 'on',
]);

const LEVEL_STEMS = {
  pemula: [
    (term) => `Manakah pernyataan yang paling tepat tentang ${term}?`,
    (term) => `Definisi ${term} yang benar adalah ...`,
    (term) => `Konsep dasar ${term} menjelaskan bahwa ...`,
  ],
  menengah: [
    (term) => `Saat menerapkan ${term} dalam tugas, pernyataan mana yang benar?`,
    (term) => `Pernyataan berikut yang tepat mengenai penggunaan ${term} adalah ...`,
    (term) => `Jika kamu memakai ${term} pada studi kasus, hal penting yang harus diperhatikan adalah ...`,
  ],
  lanjut: [
    (term) => `Analisis berikut yang paling tepat mengenai ${term} adalah ...`,
    (term) => `Pada persoalan kompleks, pernyataan yang benar tentang ${term} adalah ...`,
    (term) => `Evaluasi konsep ${term} menunjukkan bahwa ...`,
  ],
};

const GENERIC_DISTRACTORS = [
  'Mengabaikan asumsi awal dan langsung menerapkan rumus pada semua kondisi.',
  'Menghafal istilah tanpa memeriksa hubungan sebab akibat antar-konsep.',
  'Memilih solusi dengan angka terkecil tanpa memvalidasi kendala yang berlaku.',
];

const GENERIC_TERMS = [
  'Menebak jawaban berdasarkan pola tanpa analisis',
  'Menggunakan satu rumus untuk semua jenis persoalan',
  'Melewati tahap validasi karena waktu terbatas',
];

function normalizeWhitespace(text) {
  return String(text ?? '').replace(/\s+/g, ' ').trim();
}

function truncate(text, maxLength) {
  const clean = normalizeWhitespace(text);
  return clean.length <= maxLength ? clean : `${clean.slice(0, maxLength - 1).trimEnd()}…`;
}

function extractItems(markdown) {
  const items = [];
  let section = 'Materi';
  let inCode = false;

  for (const rawLine of String(markdown ?? '').split(/\r?\n/)) {
    const line = rawLine.trimEnd();

    if (/^```/.test(line.trim())) {
      inCode = !inCode;
      continue;
    }

    if (inCode) {
      continue;
    }

    const heading = line.match(/^#{2,4}\s+(.+)$/);
    if (heading) {
      section = normalizeWhitespace(heading[1]);
      continue;
    }

    const bullet = line.match(/^-\s+\*\*(.+?)\*\*\s*(?:—|–|:| -)\s*(.+)$/);
    if (!bullet) {
      continue;
    }

    const term = normalizeWhitespace(bullet[1]);
    const statement = truncate(bullet[2], 190);

    if (term.length < 2 || statement.length < 12) {
      continue;
    }

    items.push({ term, statement, section });
  }

  return items;
}

function goalTokens(goal) {
  return normalizeWhitespace(goal)
    .toLowerCase()
    .split(/[^a-z0-9áéíóúäëïöüñ]+/)
    .filter((token) => token.length >= 3 && !STOPWORDS.has(token));
}

function orderItemsByGoal(items, goal) {
  const tokens = goalTokens(goal);

  if (tokens.length === 0) {
    return [...items];
  }

  return items
    .map((item, index) => {
      const haystack = `${item.term} ${item.statement}`.toLowerCase();
      const score = tokens.reduce((total, token) => total + (haystack.includes(token) ? 1 : 0), 0);
      return { item, index, score };
    })
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((entry) => entry.item);
}

function shuffled(options) {
  const copy = [...options];

  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swapWith = Math.floor(Math.random() * (index + 1));
    [copy[index], copy[swapWith]] = [copy[swapWith], copy[index]];
  }

  return copy;
}

function buildChoiceOptions(correctText, distractorTexts, fallbackTexts) {
  const used = new Set([normalizeWhitespace(correctText).toLowerCase()]);
  const choices = [normalizeWhitespace(correctText)];

  for (const candidate of [...distractorTexts, ...fallbackTexts]) {
    const clean = normalizeWhitespace(candidate);
    const key = clean.toLowerCase();

    if (!clean || used.has(key)) {
      continue;
    }

    used.add(key);
    choices.push(clean);

    if (choices.length === 4) {
      break;
    }
  }

  let fallbackIndex = 0;
  while (choices.length < 4) {
    const clean = `${fallbackTexts[fallbackIndex % fallbackTexts.length]} (${choices.length})`;
    if (!used.has(clean.toLowerCase())) {
      used.add(clean.toLowerCase());
      choices.push(clean);
    }
    fallbackIndex += 1;
  }

  const answerText = normalizeWhitespace(correctText);
  const shuffledChoices = shuffled(choices);

  return {
    options: shuffledChoices.map((text, index) => ({
      key: String.fromCharCode(65 + index),
      text,
    })),
    answer: String.fromCharCode(65 + shuffledChoices.findIndex((text) => text === answerText)),
  };
}

function buildLocalQuestions({ material, skillLevel, questionType, goal, count }) {
  const items = orderItemsByGoal(extractItems(material.cheat_sheet_md), goal);

  if (items.length < 3) {
    throw new Error('Materi ini belum memiliki cukup poin konsep untuk menyusun kuis.');
  }

  const stems = LEVEL_STEMS[skillLevel];
  const questions = [];
  let caseIndex = 0;
  let conceptIndex = 0;

  for (let index = 0; index < count; index += 1) {
    const item = items[index % items.length];
    const round = Math.floor(index / items.length);
    let type = questionType;

    if (type === 'mixed') {
      type = index % 2 === 0 ? 'conceptual' : 'case';
      if (round % 2 === 1) {
        type = type === 'conceptual' ? 'case' : 'conceptual';
      }
    }

    const others = items.filter((entry) => entry.term !== item.term);
    const goalHint = goal ? ` Fokus belajarmu: "${goal}".` : '';

    if (type === 'case') {
      const scenario = goal
        ? `kamu diminta menyelesaikan persoalan berikut: "${goal}"`
        : `kamu menghadapi soal ${material.course_name} yang menuntut penerapan konsep`;
      const stem = caseIndex % 2 === 0
        ? `Studi kasus: ${scenario}. Konsep yang paling tepat untuk dipakai adalah ...`
        : `Dalam simulasi ${material.course_name}, ${scenario}. Pendekatan konseptual yang benar adalah ...`;
      caseIndex += 1;

      const choice = buildChoiceOptions(
        item.term,
        others.map((entry) => entry.term),
        GENERIC_TERMS
      );

      questions.push({
        id: questions.length + 1,
        type: 'case',
        prompt: stem,
        options: choice.options,
        answer: choice.answer,
        explanation: `${item.term}: ${item.statement}${goalHint}`,
        reviewSection: item.section,
      });
      continue;
    }

    const stem = stems[conceptIndex % stems.length](item.term);
    conceptIndex += 1;

    const choice = buildChoiceOptions(
      item.statement,
      others.map((entry) => entry.statement),
      GENERIC_DISTRACTORS
    );

    questions.push({
      id: questions.length + 1,
      type: 'conceptual',
      prompt: stem,
      options: choice.options,
      answer: choice.answer,
      explanation: `${item.term}: ${item.statement}${goalHint}`,
      reviewSection: item.section,
    });
  }

  return questions;
}

function parseJsonResponse(content) {
  const cleaned = String(content ?? '')
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');

    if (start === -1 || end === -1 || end <= start) {
      return null;
    }

    try {
      return JSON.parse(cleaned.slice(start, end + 1));
    } catch {
      return null;
    }
  }
}

function normalizeAiQuestions(payload, count) {
  const rawQuestions = Array.isArray(payload?.questions) ? payload.questions : [];

  if (rawQuestions.length < count) {
    return null;
  }

  const questions = [];

  for (const raw of rawQuestions.slice(0, count)) {
    const prompt = normalizeWhitespace(raw?.prompt);
    const explanation = normalizeWhitespace(raw?.explanation);
    const reviewSection = normalizeWhitespace(raw?.reviewSection || raw?.review_section || 'Materi');
    const rawOptions = Array.isArray(raw?.options) ? raw.options : [];

    if (!prompt || rawOptions.length !== 4 || !explanation) {
      return null;
    }

    const optionTexts = rawOptions.map((option) => {
      if (typeof option === 'string') {
        return normalizeWhitespace(option);
      }
      return normalizeWhitespace(option?.text ?? '');
    });

    if (optionTexts.some((text) => !text) || new Set(optionTexts.map((text) => text.toLowerCase())).size !== 4) {
      return null;
    }

    let answerIndex = raw?.answer;

    if (typeof answerIndex === 'string') {
      const letter = answerIndex.trim().toUpperCase();
      answerIndex = /^[A-D]$/.test(letter) ? letter.charCodeAt(0) - 65 : Number(letter);
    } else if (typeof raw?.answer === 'string' && Number.isFinite(Number(raw.answer))) {
      answerIndex = Number(raw.answer);
    }

    if (!Number.isInteger(answerIndex) || answerIndex < 0 || answerIndex > 3) {
      return null;
    }

    const shuffledOptions = shuffled(optionTexts);
    const correctText = optionTexts[answerIndex];
    const correctIndex = shuffledOptions.findIndex((text) => text === correctText);

    questions.push({
      id: questions.length + 1,
      type: raw?.type === 'case' ? 'case' : 'conceptual',
      prompt,
      options: shuffledOptions.map((text, index) => ({
        key: String.fromCharCode(65 + index),
        text,
      })),
      answer: String.fromCharCode(65 + correctIndex),
      explanation,
      reviewSection,
    });
  }

  return questions;
}

async function generateWithAi({ material, skillLevel, questionType, goal, count }) {
  if (!config.ai.apiKey) {
    return null;
  }

  const level = config.quiz.levels.find((entry) => entry.id === skillLevel);
  const type = config.quiz.types.find((entry) => entry.id === questionType);

  const systemPrompt = [
    'Kamu adalah penyusun kuis akademik untuk mahasiswa Indonesia.',
    'Buat soal pilihan ganda yang benar-benar berasal dari materi yang diberikan.',
    'Kembalikan HANYA JSON valid tanpa markdown.',
    'Format: {"questions":[{"prompt":"...","options":["...","...","...","..."],"answer":0,"explanation":"...","reviewSection":"..."}]}',
    'answer adalah indeks opsi yang benar (0-3). Setiap soal tepat memiliki 4 opsi yang berbeda.',
    'Sesuaikan tingkat kesulitan dengan level mahasiswa dan fokuskan soal pada tujuan belajar pengguna bila diisi.',
  ].join(' ');

  const userPrompt = [
    `Judul materi: ${material.title}`,
    `Mata kuliah: ${material.course_name} (${material.course_code}), pertemuan ${material.meeting_number}`,
    `Level: ${level?.label ?? skillLevel}. ${level?.description ?? ''}`,
    `Jenis soal: ${type?.label ?? questionType}`,
    `Tujuan belajar pengguna: ${goal || 'tidak disebutkan, gunakan cakupan materi secara seimbang'}`,
    `Jumlah soal: ${count}`,
    '',
    'Cheat sheet dosen:',
    material.cheat_sheet_md,
    '',
    'Cuplikan modul lengkap:',
    String(material.full_content_md).slice(0, 6000),
    '',
    `Buat ${count} soal dalam bahasa Indonesia. Jangan mengarang fakta di luar materi.`,
  ].join('\n');

  try {
    const response = await fetch(`${config.ai.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.ai.apiKey}`,
      },
      body: JSON.stringify({
        model: config.ai.model,
        temperature: 0.4,
        max_tokens: 2400,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
      signal: AbortSignal.timeout(20_000),
    });

    if (!response.ok) {
      throw new Error(`AI HTTP ${response.status}`);
    }

    const payload = await response.json();
    const content = payload?.choices?.[0]?.message?.content;
    const parsed = parseJsonResponse(content);
    const questions = normalizeAiQuestions(parsed, count);

    return questions ? { questions, source: 'ai' } : null;
  } catch (error) {
    logger.warn(`[quiz] Generator AI gagal, memakai mode lokal: ${error.message}`);
    return null;
  }
}

export async function generateQuiz({ material, skillLevel, questionType, goal, count }) {
  const aiResult = await generateWithAi({ material, skillLevel, questionType, goal, count });

  if (aiResult) {
    return aiResult;
  }

  return {
    questions: buildLocalQuestions({ material, skillLevel, questionType, goal, count }),
    source: 'local',
  };
}

export function publicQuestions(questions) {
  return questions.map((question) => ({
    id: question.id,
    type: question.type,
    prompt: question.prompt,
    options: question.options,
  }));
}

export function sanitizeQuizPreferences(preferences) {
  return {
    questionType: preferences.questionType,
    goal: String(preferences.goal ?? '').slice(0, 240),
    count: preferences.count,
  };
}