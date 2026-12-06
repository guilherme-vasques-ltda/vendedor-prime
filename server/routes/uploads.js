import express from 'express';
import { v4 as uuidv4 } from 'uuid';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import multer from 'multer';
import { authMiddleware } from '../utils/auth.js';
import { uploadFile, downloadFile } from '../utils/storage.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Whitelist de MIME types permitidos para upload
const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg', 'image/png', 'image/gif', 'image/webp',
  'application/pdf', 'text/xml', 'application/xml',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/zip', 'text/csv', 'application/vnd.ms-excel',
]);

const fileFilter = (req, file, cb) => {
  if (ALLOWED_MIME_TYPES.has(file.mimetype)) cb(null, true);
  else cb(new Error('Tipo de arquivo não permitido'), false);
};

// Standard file upload configuration (memory-based, uploaded to Bunny Storage)
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 }, fileFilter });

// NFe upload configuration (disk-based temp storage for XML/ZIP processing)
const nfeUpload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => {
      const tmpDir = '/tmp/nfe-uploads';
      if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });
      cb(null, tmpDir);
    },
    filename: (req, file, cb) => cb(null, `${uuidv4()}-${file.originalname}`)
  }),
  limits: { fileSize: 2 * 1024 * 1024 * 1024 },
  fileFilter
});

// XLSX upload configuration (memory-based)
const xlsxUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 }, fileFilter });

const router = express.Router();

// POST /upload - Standard file upload (to Bunny Storage)
router.post('/upload', authMiddleware, upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
    const filename = `${uuidv4()}-${req.file.originalname}`;
    const storagePath = `uploads/${filename}`;
    await uploadFile(storagePath, req.file.buffer, req.file.mimetype);
    res.json({ filename, originalname: req.file.originalname, path: `/api/objects/uploads/${filename}` });
  } catch (error) {
    console.error('Upload error:', error);
    res.status(500).json({ error: 'Failed to upload file' });
  }
});

// POST /uploads/request-url - Upload via server (replaces presigned URL flow)
router.post('/uploads/request-url', authMiddleware, upload.single('file'), async (req, res) => {
  try {
    const file = req.file;
    if (!file) {
      // Fallback: if no file in multipart, handle as JSON request for compat
      const { name } = req.body || {};
      if (!name) return res.status(400).json({ error: 'file or name is required' });
      // Return upload endpoint info for client-side redirect
      return res.json({ uploadURL: '/api/upload', objectPath: null, metadata: { name } });
    }
    const objectId = uuidv4();
    const ext = file.originalname.split('.').pop() || '';
    const storagePath = `uploads/${objectId}${ext ? '.' + ext : ''}`;
    await uploadFile(storagePath, file.buffer, file.mimetype);
    const objectPath = `/uploads/${objectId}${ext ? '.' + ext : ''}`;
    res.json({ uploadURL: null, objectPath, metadata: { name: file.originalname, size: file.size, contentType: file.mimetype } });
  } catch (error) {
    console.error('Upload URL error:', error);
    res.status(500).json({ error: 'Failed to upload file' });
  }
});

// GET /objects/* - Serve objects from Bunny Storage
router.get('/objects/{*objectPath}', authMiddleware, async (req, res) => {
  try {
    const objectPath = req.params.objectPath;
    if (!objectPath) return res.status(404).json({ error: 'Not found' });

    const response = await downloadFile(objectPath);
    if (!response) return res.status(404).json({ error: 'Not found' });

    res.set('Content-Type', response.headers.get('content-type') || 'application/octet-stream');
    const contentLength = response.headers.get('content-length');
    if (contentLength) res.set('Content-Length', contentLength);
    res.set('Cache-Control', 'private, max-age=3600');
    // Forçar download para prevenir renderização inline de HTML/SVG (stored XSS)
    const filename = path.basename(objectPath);
    res.set('Content-Disposition', `attachment; filename="${filename.replace(/"/g, '')}"`);

    const { Readable } = await import('stream');
    Readable.fromWeb(response.body).pipe(res);
  } catch (error) {
    console.error('Object serve error:', error);
    res.status(500).json({ error: 'Failed to serve object' });
  }
});

export default router;
export { upload, nfeUpload, xlsxUpload };
