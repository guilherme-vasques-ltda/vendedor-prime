import multer from 'multer';
import crypto from 'crypto';
import { uploadFile } from './utils/storage.js';

const ALLOWED_MIME_TYPES = [
  'image/jpeg', 'image/png', 'image/gif', 'image/webp',
  'application/pdf',
  'text/csv',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/plain',
];

const MAX_FILE_SIZE = 10 * 1024 * 1024;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_MIME_TYPES.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error(`Tipo de arquivo não permitido: ${file.mimetype}`));
    }
  },
});

export function registerAIChatUploadRoutes(app, authMiddleware) {
  app.post('/api/ai/chat/upload', authMiddleware, (req, res, next) => {
    upload.single('file')(req, res, (err) => {
      if (err) {
        if (err instanceof multer.MulterError) {
          return res.status(400).json({ error: `Upload error: ${err.message}` });
        }
        return res.status(400).json({ error: err.message });
      }
      next();
    });
  }, async (req, res) => {
    try {
      const file = req.file;
      if (!file) {
        return res.status(400).json({ error: 'Nenhum arquivo enviado' });
      }

      const objectId = crypto.randomUUID();
      const ext = file.originalname.split('.').pop() || '';
      const storagePath = `ai-attachments/${objectId}${ext ? '.' + ext : ''}`;

      await uploadFile(storagePath, file.buffer, file.mimetype);

      const objectPath = `/objects/ai-attachments/${objectId}${ext ? '.' + ext : ''}`;

      res.json({
        objectPath,
        fileName: file.originalname,
        contentType: file.mimetype,
        size: file.size,
      });
    } catch (error) {
      console.error('AI chat upload error:', error);
      res.status(500).json({ error: 'Erro ao fazer upload do arquivo' });
    }
  });
}
