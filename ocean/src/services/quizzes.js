import { one, query, transaction } from '../config/database.js';
import { AppError, assert } from '../utils/errors.js';

function parseJson(value, fallback) {
  if (value === null || value === undefined) {
    return fallback;
  }

  if (typeof value === 'object') {
    return value;
  }

  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

async function loadSession(connection, sessionId, userId, lock = false) {
  const [rows] = await connection.query(
    `SELECT qs.*, m.title AS material_title, m.meeting_number,
            c.id AS course_id, c.course_name, c.course_code, c.lecturer_name
       FROM quiz_sessions qs
       JOIN materials m ON m.id = qs.material_id
       JOIN courses c ON c.id = m.course_id
      WHERE qs.id = ? AND qs.user_id = ?
      LIMIT 1 ${lock ? 'FOR UPDATE' : ''}`,
    [sessionId, userId]
  );

  const row = rows[0] ?? null;

  if (!row) {
    return null;
  }

  return {
    ...row,
    questions: parseJson(row.questions_json, []),
    answers: parseJson(row.answers_json, []),
    preferences: parseJson(row.user_preference, {}),
  };
}

export async function createQuizSession({ userId, materialId, skillLevel, preferences, questions, source }) {
  const result = await query(
    `INSERT INTO quiz_sessions
       (user_id, material_id, skill_level, user_preference, questions_json, answers_json, generation_source)
     VALUES (?, ?, ?, ?, ?, JSON_ARRAY(), ?)`,
    [
      userId,
      materialId,
      skillLevel,
      JSON.stringify(preferences),
      JSON.stringify(questions),
      source,
    ]
  );

  return result.insertId;
}

export async function getQuizSession(sessionId, userId) {
  const session = await one(
    `SELECT qs.*, m.title AS material_title, m.meeting_number,
            c.id AS course_id, c.course_name, c.course_code, c.lecturer_name
       FROM quiz_sessions qs
       JOIN materials m ON m.id = qs.material_id
       JOIN courses c ON c.id = m.course_id
      WHERE qs.id = ? AND qs.user_id = ?
      LIMIT 1`,
    [sessionId, userId]
  );

  if (!session) {
    return null;
  }

  return {
    ...session,
    questions: parseJson(session.questions_json, []),
    answers: parseJson(session.answers_json, []),
    preferences: parseJson(session.user_preference, {}),
  };
}

export async function submitAnswer(sessionId, userId, input) {
  return transaction(async (connection) => {
    const session = await loadSession(connection, sessionId, userId, true);

    if (!session) {
      throw new AppError('Sesi kuis tidak ditemukan.', 404, 'quiz_not_found');
    }

    if (session.finished_at) {
      throw new AppError('Kuis sudah selesai.', 409, 'quiz_finished');
    }

    const index = Number(input.index);
    const choice = String(input.choice ?? '').toUpperCase();

    assert(Number.isInteger(index) && index >= 0 && index < session.questions.length, 'Nomor soal tidak valid.');
    assert(/^[A-D]$/.test(choice), 'Pilihan jawaban tidak valid.');

    if (session.answers.some((answer) => Number(answer.index) === index)) {
      throw new AppError('Soal ini sudah dijawab.', 409, 'already_answered');
    }

    const question = session.questions[index];
    const option = question.options.find((entry) => entry.key === choice);

    assert(option, 'Pilihan jawaban tidak tersedia pada soal ini.');
    assert(question.answer, 'Kunci jawaban soal tidak tersedia.', 500, 'invalid_question');

    const correct = question.answer === choice;
    const answers = [
      ...session.answers,
      { index, choice, correct },
    ];

    await connection.execute(
      `UPDATE quiz_sessions SET answers_json = ? WHERE id = ?`,
      [JSON.stringify(answers), sessionId]
    );

    return {
      index,
      choice,
      correct,
      correctAnswer: question.answer,
      explanation: question.explanation,
      reviewSection: question.reviewSection,
      answeredCount: answers.length,
      total: session.questions.length,
    };
  });
}

export async function finishQuiz(sessionId, userId) {
  return transaction(async (connection) => {
    const session = await loadSession(connection, sessionId, userId, true);

    if (!session) {
      throw new AppError('Sesi kuis tidak ditemukan.', 404, 'quiz_not_found');
    }

    if (session.finished_at) {
      return {
        score: session.score,
        correct: session.answers.filter((answer) => answer.correct).length,
        total: session.questions.length,
        alreadyFinished: true,
      };
    }

    assert(
      session.answers.length >= session.questions.length,
      'Jawab semua soal sebelum menyelesaikan kuis agar skor dihitung adil.',
      400,
      'incomplete_answers'
    );

    const correct = session.answers.filter((answer) => answer.correct).length;
    const total = session.questions.length;
    const score = Math.round((correct / total) * 100);

    await connection.execute(
      `UPDATE quiz_sessions SET score = ?, finished_at = NOW() WHERE id = ?`,
      [score, sessionId]
    );

    return { score, correct, total, alreadyFinished: false };
  });
}

export async function listQuizSessions(userId, limit = 20) {
  const rows = await query(
    `SELECT qs.id, qs.skill_level, qs.score, qs.started_at, qs.finished_at, qs.created_at,
            qs.questions_json, qs.answers_json,
            m.title AS material_title, m.meeting_number,
            c.course_name, c.course_code
       FROM quiz_sessions qs
       JOIN materials m ON m.id = qs.material_id
       JOIN courses c ON c.id = m.course_id
      WHERE qs.user_id = ?
      ORDER BY qs.created_at DESC
      LIMIT ?`,
    [userId, limit]
  );

  return rows.map((row) => {
    const questions = parseJson(row.questions_json, []);
    const answers = parseJson(row.answers_json, []);
    return {
      ...row,
      total: questions.length,
      answered: answers.length,
      correct: answers.filter((answer) => answer.correct).length,
    };
  });
}

export function buildResult(session) {
  const answersByIndex = new Map(
    session.answers.map((answer) => [Number(answer.index), answer])
  );

  const review = session.questions.map((question, index) => {
    const answer = answersByIndex.get(index) ?? null;
    return {
      index,
      question,
      answer,
      isCorrect: answer?.correct === true,
      userOption: answer
        ? question.options.find((option) => option.key === answer.choice) ?? null
        : null,
      correctOption: question.options.find((option) => option.key === question.answer) ?? null,
    };
  });

  return {
    correct: review.filter((item) => item.isCorrect).length,
    total: session.questions.length,
    review,
  };
}