const path = require('path');
const dotenv = require('dotenv');

// Loads backend/.env (existing process.env values take precedence).
dotenv.config({ path: path.resolve(__dirname, '..', '..', '.env') });

const backendRoot = path.resolve(__dirname, '..', '..');

const env = {
  NODE_ENV: process.env.NODE_ENV || 'development',
  PORT: Number(process.env.PORT) || 5000,
  DATABASE_URL: process.env.DATABASE_URL,
  JWT_SECRET: process.env.JWT_SECRET || 'dev-insecure-secret-change-me',
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '7d',
  CORS_ORIGIN: process.env.CORS_ORIGIN || '*',
  UPLOAD_DIR: path.resolve(backendRoot, process.env.UPLOAD_DIR || 'uploads'),
  MAX_FILE_SIZE: (Number(process.env.MAX_FILE_SIZE_MB) || 5) * 1024 * 1024,
  MAX_FILE_SIZE_MB: Number(process.env.MAX_FILE_SIZE_MB) || 5,
  RATE_LIMIT_DISABLED:
    process.env.RATE_LIMIT_DISABLED === 'true' || process.env.NODE_ENV === 'test',
};

if (env.NODE_ENV === 'production' && (!process.env.JWT_SECRET || env.JWT_SECRET.length < 32)) {
  throw new Error('JWT_SECRET must be set to a strong value (>= 32 characters) in production');
}

module.exports = env;
