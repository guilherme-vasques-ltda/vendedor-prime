import { stopSignal } from './utils/stopSignal.js';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import cookieParser from 'cookie-parser';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';

import { createShutdown } from './utils/shutdown.js';
import { runMigrations } from './migrations.js';
import { authMiddleware } from './utils/auth.js';

import authRouter from './routes/auth.js';
import uploadsRouter from './routes/uploads.js';
import { downloadFile } from './utils/storage.js';
import entitiesRouter from './routes/entities.js';
import functionsRouter from './routes/functions.js';
import nfeRouter, { setNfeHelpers } from './routes/nfe.js';
import { lancarContasPagarNFe, lancarEstoqueNFe, lancarEstoqueSaidaNFe, lancarEstoqueDevolucaoNFe, lancarTransferenciaSimbolica } from './routes/functions.js';
setNfeHelpers({ lancarContasPagarNFe, lancarEstoqueNFe, lancarEstoqueSaidaNFe, lancarEstoqueDevolucaoNFe, lancarTransferenciaSimbolica });
import nfseRouter from './routes/nfse.js';
import cteRouter from './routes/cte.js';
import estoqueRouter from './routes/estoque.js';
import produtosRouter from './routes/produtos.js';
import contatosRouter from './routes/contatos.js';
import canalVendasRouter from './routes/canal-vendas.js';
import cockpitCanaisRouter from './routes/cockpit-canais.js';
import openFinanceRouter from './routes/openfinance.js';
import dasSimplesRouter from './routes/das-simples.js';
import parcelamentoRouter from './routes/parcelamento.js';
import { startAmazonHistoricalBackfillWorker } from './services/cockpit-canais/amazonAutoBackfillWorker.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_ORIGINS = process.env.ALLOWED_ORIGINS
  ? process.env.ALLOWED_ORIGINS.split(',').map(o => o.trim())
  : ['http://localhost:5000', 'http://localhost:3000', 'http://localhost:4173'];

const app = express();
app.set('trust proxy', 1);

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", "data:", "blob:"],
      connectSrc: ["'self'"],
      fontSrc: ["'self'", "data:"],
      objectSrc: ["'none'"],
      frameAncestors: ["'none'"],
    },
  },
  crossOriginEmbedderPolicy: false,
}));

app.use(cors({
  origin: (origin, callback) => {
    if (!origin) return callback(null, true);
    if (ALLOWED_ORIGINS.includes(origin)) return callback(null, true);
    callback(new Error(`CORS bloqueado: ${origin}`));
  },
  credentials: true,
}));

// Rate limiting global: 500 req/min por IP
app.use('/api', rateLimit({
  windowMs: 60 * 1000,
  max: 500,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Muitas requisições. Tente novamente em breve.' },
  validate: false,
}));

// Rate limiting estrito para autenticação: 20 tentativas/15min por IP
app.use('/api/auth', rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Muitas tentativas de login. Aguarde 15 minutos.' },
  skipSuccessfulRequests: true,
  validate: false,
}));

app.use(express.json({ limit: '10mb' }));
app.use(cookieParser());

app.use((req, res, next) => {
  res.set('Cache-Control', 'no-cache, no-store, must-revalidate');
  next();
});

// Nota: o endpoint público /uploads/:filename foi removido por segurança (Wave 4).
// Arquivos agora são servidos via /api/objects/uploads/:filename (autenticado).

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.use('/api/auth', authRouter);
app.use('/api', uploadsRouter);
app.use('/api/entities', entitiesRouter);
app.use('/api/functions', functionsRouter);
app.use('/api', nfeRouter);
app.use('/api', nfseRouter);
app.use('/api', cteRouter);
app.use('/api', estoqueRouter);
app.use('/api', produtosRouter);
app.use('/api', contatosRouter);
app.use('/api', canalVendasRouter);
app.use('/api/cockpit-canais', cockpitCanaisRouter);
app.use('/api/openfinance', openFinanceRouter);
app.use('/api', dasSimplesRouter);
app.use('/api', parcelamentoRouter);

import { registerAIRoutes } from './ai-assistant.js';
import { pool } from './utils/db.js';
registerAIRoutes(app, pool, authMiddleware);

import { registerAIChatUploadRoutes } from './ai-attachments.js';
registerAIChatUploadRoutes(app, authMiddleware);

const distPath = path.join(__dirname, '..', 'dist');
if (fs.existsSync(distPath)) {
  app.use(express.static(distPath));
  app.get('/{*path}', (req, res) => {
    res.sendFile(path.join(distPath, 'index.html'));
  });
}

app.use((err, req, res, next) => {
  console.error('[ERROR]', err.stack || err.message);
  res.status(err.status || 500).json({
    error: process.env.NODE_ENV === 'production' ? 'Erro interno do servidor' : err.message
  });
});

if (!stopSignal.aborted) {
  const migrationsReady = runMigrations()
    .then(() => true)
    .catch(err => {
      console.error('Migration error:', err);
      return false;
    });
  const port = process.env.PORT || 3001;
  const server = app.listen(port, '0.0.0.0', () => {
    console.log(`Server running on port ${port}`);
  });
  const shutdown = createShutdown(server, pool, migrationsReady, startAmazonHistoricalBackfillWorker);
  stopSignal.addEventListener('abort', shutdown, { once: true });
}
