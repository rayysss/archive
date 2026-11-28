import { Server } from 'socket.io';
import { one } from '../config/database.js';
import { sendMessage, endRoom, getRoomMemberSummary } from '../services/rooms.js';
import { parseId } from '../utils/parse.js';
import { AppError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';

// Hanya pesan yang memang disusun untuk pengguna yang boleh dikirim ke
// klien. Error tak terduga (misalnya SQL) cukup dicatat di server.
function publicMessage(error, fallback) {
  return error instanceof AppError ? error.message : fallback;
}

async function isParticipant(roomId, userId) {
  const row = await one(
    `SELECT 1 AS ok FROM room_participants WHERE room_id = ? AND user_id = ? LIMIT 1`,
    [roomId, userId]
  );
  return Boolean(row);
}

export function createSocketServer(httpServer, sessionMiddleware) {
  const io = new Server(httpServer, {
    cors: { origin: [] },
    serveClient: true,
  });

  io.engine.use(sessionMiddleware);

  io.use((socket, next) => {
    const session = socket.request.session;
    if (!session?.userId) {
      next(new Error('unauthorized'));
      return;
    }
    socket.userId = Number(session.userId);
    next();
  });

  io.on('connection', (socket) => {
    socket.join(`user:${socket.userId}`);

    socket.on('room:join', async (payload) => {
      try {
        const roomId = parseId(payload?.roomId);
        if (!roomId) return;

        if (!(await isParticipant(roomId, socket.userId))) {
          socket.emit('room:error', { error: 'Kamu bukan peserta ruang ini.' });
          return;
        }

        socket.join(`room:${roomId}`);
        socket.emit('room:joined', { roomId });
        socket.to(`room:${roomId}`).emit('room:presence', {
          userId: socket.userId,
          state: 'online',
        });

        const summary = await getRoomMemberSummary(roomId);
        if (summary) {
          io.to(`room:${roomId}`).emit('room:members', summary);
        }
      } catch (error) {
        logger.error('[socket] room:join', error);
        socket.emit('room:error', { error: 'Gagal masuk ruang belajar.' });
      }
    });

    socket.on('room:leave', (payload) => {
      const roomId = parseId(payload?.roomId);
      if (!roomId) return;

      socket.leave(`room:${roomId}`);
    });

    // Kirim pesan dengan ack agar klien tahu pesan benar-benar tersimpan.
    socket.on('chat:send', async (payload, ack) => {
      const respond = typeof ack === 'function' ? ack : () => {};

      try {
        const roomId = parseId(payload?.roomId);

        if (!roomId) {
          respond({ ok: false, error: 'Ruang belajar tidak valid.' });
          return;
        }

        if (!(await isParticipant(roomId, socket.userId))) {
          respond({ ok: false, error: 'Kamu bukan peserta ruang ini.' });
          return;
        }

        // Pastikan socket terdaftar di room agar pesan baru ikut diterima.
        socket.join(`room:${roomId}`);

        const message = await sendMessage({
          roomId,
          userId: socket.userId,
          content: payload?.content,
          messageType: payload?.messageType,
        });

        io.to(`room:${roomId}`).emit('chat:new', message);
        respond({ ok: true, message });
      } catch (error) {
        logger.error('[socket] chat:send', error);
        respond({ ok: false, error: publicMessage(error, 'Pesan tidak dapat dikirim.') });
      }
    });

    socket.on('chat:typing', async (payload) => {
      const roomId = parseId(payload?.roomId);
      if (!roomId) return;

      try {
        if (!(await isParticipant(roomId, socket.userId))) {
          return;
        }
      } catch {
        return;
      }

      socket.to(`room:${roomId}`).emit('chat:typing', {
        userId: socket.userId,
        typing: Boolean(payload?.typing),
      });
    });

    socket.on('room:end', async (payload) => {
      try {
        const roomId = parseId(payload?.roomId);
        if (!roomId) return;

        await endRoom(roomId, socket.userId);
        io.to(`room:${roomId}`).emit('room:ended', { roomId });
      } catch (error) {
        logger.error('[socket] room:end', error);
        socket.emit('room:error', { error: publicMessage(error, 'Gagal mengakhiri sesi.') });
      }
    });
  });

  return io;
}