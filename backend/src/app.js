const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const multer = require('multer');

const authRoutes = require('./routes/authRoutes');
const announcementRoutes = require('./routes/announcementRoutes');
const adminRoutes = require('./routes/adminRoutes');
const classRoutes = require('./routes/classRoutes');
const liveClassRoutes = require('./routes/liveClassRoutes');
const recordedLessonRoutes = require('./routes/recordedLessonRoutes');
const materialRoutes = require('./routes/materialRoutes');
const quizRoutes = require('./routes/quizRoutes');
const parentRoutes = require('./routes/parentRoutes');
const paymentRoutes = require('./routes/paymentRoutes');

const app = express();

// Trust first proxy (Cloudflare / Nginx / Render / Railway) for accurate HTTPS protocol & client IP
app.set('trust proxy', 1);

// Security middleware
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' }, // Allows cross-origin PDF viewing
  crossOriginEmbedderPolicy: false,
  xFrameOptions: false, // Disables X-Frame-Options to allow frontend PDF preview iframe
  contentSecurityPolicy: false, // Disables default CSP that blocks iframe embedding
}));

// Strict CORS configuration
const allowedOrigins = [
  'http://localhost:5173',
  'http://localhost:5000',
  'http://localhost:5001',
  'https://wishwin-education.vercel.app',
  ...(process.env.FRONTEND_URL ? process.env.FRONTEND_URL.split(',').map((o) => o.trim()) : []),
].filter(Boolean);

app.use(cors({
  origin: (origin, callback) => {
    // Allow requests with no origin (server-to-server, mobile apps, health checks)
    if (!origin) return callback(null, true);
    if (
      allowedOrigins.includes(origin) ||
      (process.env.NODE_ENV !== 'production' && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin))
    ) {
      return callback(null, true);
    }
    return callback(new Error('Not allowed by CORS policy'));
  },
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Accept', 'Origin'],
  credentials: true,
  optionsSuccessStatus: 204,
}));

// Rate limiters
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 25, // Limit each IP to 25 auth requests per window
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many authentication attempts. Please try again after 15 minutes.',
  },
});

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 600,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many requests from this IP. Please slow down and try again shortly.',
  },
});

// Body parsing middleware with explicit size limits
app.use(express.json({ limit: '250kb' }));
app.use(express.urlencoded({ extended: true, limit: '250kb' }));

// Serve static uploads locally for dev mode with security headers
app.use(
  '/uploads',
  (req, res, next) => {
    res.removeHeader('X-Frame-Options');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    next();
  },
  express.static(require('path').join(__dirname, '../uploads'))
);

// Health check endpoint (Step A3)
app.get('/api/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
    service: 'Wishwin LMS API',
  });
});

// Apply rate limiters & API Routes
app.use('/api/auth', authLimiter, authRoutes);
app.use('/api', apiLimiter);
app.use('/api/announcements', announcementRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/classes', classRoutes);
app.use('/api/live-classes', liveClassRoutes);
app.use('/api/live', liveClassRoutes);
app.use('/api/recordings', recordedLessonRoutes);
app.use('/api/recorded-lessons', recordedLessonRoutes);
app.use('/api/materials', materialRoutes);
app.use('/api/learning-materials', materialRoutes);
app.use('/api/quizzes', quizRoutes);
app.use('/api/parent', parentRoutes);
app.use('/api/payments', paymentRoutes);

// Centralized Global Error Handler (handles Multer, CORS, and malformed JSON errors cleanly)
app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    const msg =
      err.code === 'LIMIT_FILE_SIZE'
        ? 'Uploaded file exceeds the maximum allowed file size.'
        : `File upload error: ${err.message}`;
    return res.status(400).json({
      success: false,
      message: msg,
    });
  }

  if (err && err.message && (err.message.startsWith('Invalid file type') || err.message.includes('CORS'))) {
    return res.status(400).json({
      success: false,
      message: err.message,
    });
  }

  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({
      success: false,
      message: 'Invalid JSON request payload.',
    });
  }

  console.error('Unhandled application error:', err);
  return res.status(500).json({
    success: false,
    message: 'An unexpected internal server error occurred.',
  });
});

module.exports = app;
