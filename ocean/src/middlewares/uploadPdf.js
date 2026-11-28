import multer from 'multer';
import { config } from '../config/index.js';

/**
 * File ditahan di memori sampai CSRF dan validasi teks lolos, sehingga
 * tidak ada file yatim di disk saat permintaan ditolak.
 */
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: config.upload.maxBytes,
    files: 1,
    fields: 20,
  },
  fileFilter: (req, file, callback) => {
    const name = String(file.originalname ?? '');
    const mime = String(file.mimetype ?? '').toLowerCase();
    const looksLikePdf = /\.pdf$/i.test(name) && mime === 'application/pdf';

    if (!looksLikePdf) {
      const error = new Error('Format lampiran tidak didukung.');
      error.code = 'INVALID_PDF_TYPE';
      callback(error);
      return;
    }

    callback(null, true);
  },
});

export function uploadPdf(req, res, next) {
  upload.single('file')(req, res, (error) => {
    if (!error) {
      next();
      return;
    }

    if (error.code === 'LIMIT_FILE_SIZE') {
      req.uploadError = `Ukuran PDF maksimal ${config.upload.maxMb} MB.`;
    } else if (error.code === 'LIMIT_FILE_COUNT' || error.code === 'LIMIT_UNEXPECTED_FILE') {
      req.uploadError = 'Hanya satu file PDF yang boleh diunggah.';
    } else {
      req.uploadError = 'Lampiran harus berupa file PDF.';
    }

    next();
  });
}