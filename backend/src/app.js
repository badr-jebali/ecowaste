const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const morgan = require('morgan');
const { rateLimit } = require('express-rate-limit');
const env = require('./config/environment');
const routes = require('./routes');
const healthController = require('./controllers/health.controller');
const { notFound, errorHandler } = require('./middleware/error');

const app = express();

app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use(
  helmet({
    // Images are fetched cross-origin (Next.js :3000 -> API :5000) with an Authorization header.
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

const corsOrigin = env.CORS_ORIGIN === '*' ? '*' : env.CORS_ORIGIN.split(',').map((origin) => origin.trim());
app.use(cors({ origin: corsOrigin, methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'] }));

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

if (env.NODE_ENV !== 'test') {
  app.use(morgan(env.NODE_ENV === 'development' ? 'dev' : 'combined'));
}

// Health check (no auth, before rate limiting)
app.get('/health', healthController.check);

// Basic rate limiting (disabled in tests)
if (!env.RATE_LIMIT_DISABLED) {
  const limiterOptions = {
    windowMs: 15 * 60 * 1000,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { success: false, message: 'Too many requests, please try again later' },
  };
  const apiLimiter = rateLimit({ ...limiterOptions, limit: 1000 });
  // Stricter limit on credential endpoints; session checks (GET /auth/me) and CORS preflights are skipped.
  const authLimiter = rateLimit({
    ...limiterOptions,
    limit: 100,
    skip: (req) => req.method === 'GET' || req.method === 'OPTIONS',
  });
  app.use('/api/v1/auth', authLimiter);
  app.use('/api/v1', apiLimiter);
}

app.use('/api/v1', routes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
