import multer from 'multer';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { uid } from './util.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const uploadsDir = process.env.SUKURA_DATA_DIR
  ? path.join(process.env.SUKURA_DATA_DIR, 'uploads')
  : path.join(__dirname, '..', 'uploads');
fs.mkdirSync(uploadsDir, { recursive: true });

const ALLOWED = new Map([
  ['image/jpeg', '.jpg'], ['image/png', '.png'], ['image/webp', '.webp'], ['image/avif', '.avif'],
  ['video/mp4', '.mp4'], ['video/webm', '.webm'], ['video/quicktime', '.mov'],
]);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadsDir),
  // The extension comes from the declared type, never from the client filename,
  // so an upload named page.html can never be served back as HTML.
  filename: (_req, file, cb) => {
    cb(null, `${Date.now()}-${uid()}${ALLOWED.get(file.mimetype) || '.bin'}`);
  },
});

export const upload = multer({
  storage,
  limits: { fileSize: 60 * 1024 * 1024, files: 8 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED.has(file.mimetype)) {
      return cb(new Error('Unsupported file type. Use JPG, PNG, WebP, MP4 or WebM.'));
    }
    cb(null, true);
  },
});
