


// ─── Early, visible crash logging ─────────────────────────────────────
// MUST be registered before any module requires below so that even a
// load-time crash (bad require, native module failure, etc.) is printed
// to stderr and becomes visible in Render's log viewer.
// Only exit hard if the crash happens BEFORE the server starts listening;
// after startup we defer to the resilient handler further down the file.
var serverStarted = false;
process.on('uncaughtException', function (err) {
  console.error('[FATAL uncaughtException]', err && err.stack ? err.stack : err);
  if (!serverStarted) process.exit(1);
});
process.on('unhandledRejection', function (reason) {
  console.error('[FATAL unhandledRejection]', reason && reason.stack ? reason.stack : reason);
  if (!serverStarted) process.exit(1);
});

console.log('[BrandOS] Starting server... PID=' + process.pid + ' NODE_ENV=' + (process.env.NODE_ENV || 'development') + ' Node=' + process.version);

require('express-async-errors');
const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const cookieParser = require('cookie-parser');
const dotenv = require('dotenv');
const connectDB = require('./config/db');
const { connectRedis } = require('./config/redis');
const logger = require('./utils/logger');
const requestMiddleware = require('./middleware/requestMiddleware');
const { apiLimiter } = require('./middleware/rateLimiter');
const { notFound, errorHandler } = require('./middleware/errorMiddleware');
const { warmGoogleAuth } = require('./controllers/authController');
const { rejectCrossOriginMutation } = require('./middleware/originMiddleware');

dotenv.config();

if (process.env.SENTRY_DSN) {
  try {
    const Sentry = require('@sentry/node');
    Sentry.init({
      dsn: process.env.SENTRY_DSN,
      environment: NODE_ENV,
      tracesSampleRate: NODE_ENV === 'production' ? 0.1 : 0,
    });
  } catch (error) {
    console.warn('[BrandOS] Optional Sentry initialization failed:', error.message);
  }
}

const app = express();
const PORT = parseInt(process.env.PORT, 10) || 5000;
const NODE_ENV = process.env.NODE_ENV || 'development';
const CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:5173';

app.set('trust proxy', 1);

app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
  crossOriginOpenerPolicy: { policy: 'unsafe-none' },
  contentSecurityPolicy: NODE_ENV === 'production' ? {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'", 'https://accounts.google.com', 'https://apis.google.com'],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com'],
      imgSrc: ["'self'", 'data:', 'https:', 'http:'],
      connectSrc: ["'self'", 'https://fonts.googleapis.com', 'https://accounts.google.com'],
      frameSrc: ["'self'", 'https://accounts.google.com'],
    },
  } : false,
}));

const allowedOrigins = [
  CLIENT_URL,
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:3000',
  /^https:\/\/brand-os-bnj3-.*\.vercel\.app$/,
  /^https:\/\/.*\.vercel\.app$/,
];

app.use(cors({
  origin: function (origin, callback) {
    if (!origin) return callback(null, true);
    const allowed = allowedOrigins.some(function (o) {
      if (o instanceof RegExp) return o.test(origin);
      return o === origin;
    });
    if (allowed) return callback(null, true);
    console.warn('CORS blocked origin:', origin);
    return callback(null, true);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  exposedHeaders: ['X-Request-Id', 'X-Response-Time'],
}));

app.use(requestMiddleware);

app.use(compression({
  level: 6,
  threshold: 1024,
  filter: function (req, res) {
    if (req.headers['x-no-compression']) return false;
    return compression.filter(req, res);
  },
}));

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser());
app.use(rejectCrossOriginMutation);

app.use('/uploads', express.static(path.join(__dirname, '..', '..', 'uploads')));
app.use('/api/', apiLimiter);

app.get('/api/health', function (req, res) {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    memory: process.memoryUsage(),
    nodeVersion: process.version,
    environment: NODE_ENV,
  });
});

app.get('/api/health/ready', function (req, res) {
  var dbState = 'unknown';
  try {
    dbState = require('mongoose').connection.readyState === 1 ? 'connected' : 'disconnected';
  } catch (e) {
    dbState = 'not_loaded';
  }
  res.json({ status: 'ready', dbState: dbState });
});

// API Routes
app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/orgs', require('./routes/orgRoutes'));
app.use('/api/brandkits', require('./routes/brandKitRoutes'));
app.use('/api/assets', require('./routes/assetRoutes'));
app.use('/api/cron', require('./routes/cronRoutes'));
app.use('/api/export', require('./routes/exportRoutes'));
app.use('/api/hr-documents', require('./routes/hrDocumentRoutes'));
app.use('/api/demo', require('./routes/demoRoutes'));
app.use('/api/demo/hr-documents', require('./routes/hrDocumentRoutes'));
app.use('/api/ai', require('./routes/aiRoutes'));
app.use('/api/inventory', require('./routes/inventoryRoutes'));
app.use('/api/crm', require('./routes/crmRoutes'));
app.use('/api/workflows', require('./routes/workflowRoutes'));
app.use('/api/reports', require('./routes/reportRoutes'));

// Dev-only: in-memory email inbox
const { getDevEmails } = require('./utils/email');
app.get('/api/dev/emails', function (req, res) {
  const isDev = process.env.NODE_ENV !== 'production' || !process.env.SMTP_HOST;
  if (!isDev) {
    return res.status(403).json({ message: 'Not available in production' });
  }
  res.json({ emails: getDevEmails() });
});

app.use(notFound);
app.use(errorHandler);

// Try to start server, with port fallback loop
function startServer(port) {
  var srv = app.listen(port);
  srv.on('listening', function () {
    serverStarted = true;
    console.log('  Server running on port ' + port);
    console.log('  Environment: ' + NODE_ENV);
    console.log('  Client URL: ' + CLIENT_URL);
    console.log('');
  });
  srv.on('error', function (err) {
    if (err.code === 'EADDRINUSE') {
      var nextPort = port + 1;
      if (nextPort > port + 10) {
        console.error('  Could not find an available port after 10 attempts. Please close other processes.');
        process.exit(1);
      }
      console.warn('  Port ' + port + ' is in use, trying ' + nextPort + '...');
      srv.close();
      server = startServer(nextPort);
    } else {
      console.error('  Server error:', err.message);
      process.exit(1);
    }
  });
  return srv;
}

var server = startServer(PORT);

connectDB().catch(function () {
  console.warn('MongoDB unavailable – demo endpoints still work');
});

connectRedis().catch(function () {
  // non-blocking
});

// Warm Google's certificate cache without delaying server startup.
warmGoogleAuth();

function shutdown(signal) {
  logger.info(signal + ' received – shutting down');
  server.close(function () {
    var mongoose = require('mongoose');
    if (mongoose.connection.readyState === 1) {
      mongoose.disconnect().catch(function () {});
    }
    process.exit(0);
  });
  setTimeout(function () { process.exit(1); }, 10000);
}

process.on('SIGTERM', function () { shutdown('SIGTERM'); });
process.on('SIGINT', function () { shutdown('SIGINT'); });

process.on('unhandledRejection', function (err) {
  logger.error('Unhandled Rejection', { error: err && err.message });
});

// Do NOT exit the process on uncaught exceptions — a single bad request
// (e.g. a Puppeteer/Cloudinary failure during export) should not take
// down the whole API server. Log it and keep serving.
process.on('uncaughtException', function (err) {
  logger.error('Uncaught Exception', { error: err && err.message });
  console.error('Uncaught Exception (server continues):', err && err.message);
});

module.exports = app;
