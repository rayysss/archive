import nodemailer from 'nodemailer';
import { config } from '../config/index.js';
import { logger } from '../utils/logger.js';

let transport = null;

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getTransport() {
  if (!config.mail.host) {
    return null;
  }

  if (!transport) {
    transport = nodemailer.createTransport({
      host: config.mail.host,
      port: config.mail.port,
      secure: config.mail.secure,
      auth: config.mail.user
        ? { user: config.mail.user, pass: config.mail.pass }
        : undefined,
    });
  }

  return transport;
}

export function buildResetUrl(rawToken) {
  const base = config.appUrl.replace(/\/$/, '');
  return `${base}/reset-token?token=${encodeURIComponent(rawToken)}`;
}

/**
 * Mengirim link reset. Bila SMTP belum diatur atau gagal, link dicetak
 * ke terminal sebagai fallback demo sesuai kebutuhan hackathon.
 */
export async function sendTokenResetEmail({ to, name, url }) {
  const minutes = Math.round(config.auth.resetTtlMs / 60_000);
  const subject = 'Reset token masuk OceanStudy';
  const text = [
    `Halo ${name},`,
    '',
    'Kami menerima permintaan untuk mengubah token masuk 6 digit akun OceanStudy Anda.',
    `Buka tautan berikut dalam ${minutes} menit:`,
    url,
    '',
    'Tautan hanya bisa dipakai sekali. Abaikan email ini bila Anda tidak meminta reset.',
  ].join('\n');

  const html = `
    <div style="font-family:Segoe UI,Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#123C45">
      <p style="margin:0 0 4px;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#5E7173">OceanStudy</p>
      <h1 style="margin:0 0 12px;font-size:20px">Reset token masuk</h1>
      <p style="font-size:14px;line-height:1.6;color:#52666C">Halo ${escapeHtml(name)}, kami menerima permintaan untuk mengubah token masuk 6 digit akun Anda.</p>
      <p style="margin:20px 0">
        <a href="${escapeHtml(url)}" style="display:inline-block;background:#0B7A74;color:#ffffff;text-decoration:none;padding:12px 18px;border-radius:10px;font-weight:600;font-size:14px">Ubah token saya</a>
      </p>
      <p style="font-size:12.5px;line-height:1.6;color:#5E7173">Tautan berlaku ${minutes} menit dan hanya bisa dipakai sekali. Bila Anda tidak meminta reset, abaikan email ini.</p>
    </div>
  `;

  const tx = getTransport();

  if (!tx) {
    logger.warn(`[mail] SMTP belum dikonfigurasi. Link reset untuk ${to}: ${url}`);
    return { delivered: false, url };
  }

  try {
    await tx.sendMail({
      from: config.mail.from,
      to,
      subject,
      text,
      html,
    });
    logger.info(`[mail] Link reset dikirim ke ${to}.`);
    return { delivered: true };
  } catch (error) {
    logger.error(`[mail] Gagal mengirim ke ${to}: ${error.message}`);
    logger.warn(`[mail] Fallback link reset untuk ${to}: ${url}`);
    return { delivered: false, url };
  }
}