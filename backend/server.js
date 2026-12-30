const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const mongoose = require('mongoose');
require('dotenv').config();

const connectDB = require('./config/database');
const aiConfig = require('./config/aiConfig');
const errorHandler = require('./middleware/errorMiddleware');
const ApiResponse = require('./utils/apiResponse');

const authRoutes = require('./routes/authRoutes');
const vacancyRoutes = require('./routes/vacancyRoutes');
const vacancyRequestRoutes = require('./routes/vacancyRequestRoutes');
const applicationRoutes = require('./routes/applicationRoutes');
const screeningRoutes = require('./routes/screeningRoutes');

const app = express();

// Security Middleware
app.use(helmet());
app.use(
  cors({
    origin: process.env.CLIENT_URL ? process.env.CLIENT_URL.split(',') : true,
    credentials: true
  })
);
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many requests, please try again later.', errors: null }
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 50,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many authentication attempts, please try again later.', errors: null }
});

app.use('/api', apiLimiter);
app.use(['/api/auth/login', '/api/auth/register', '/api/auth/forgot-password', '/api/auth/reset-password'], authLimiter);

// Note: /uploads is intentionally NOT served statically to protect candidate CV files.
// Authorised CV downloads are served through GET /api/applications/:id/cv.

// Mount All Routes (Sprint 1)
app.use('/api/auth', authRoutes);
app.use('/api/vacancies', vacancyRoutes);
app.use('/api/vacancy-requests', vacancyRequestRoutes);
app.use('/api/applications', applicationRoutes);
app.use('/api/screening', screeningRoutes);

app.get('/', (req, res) => {
  res.json({
    success: true,
    message: 'Surge Global AI-Assisted Hiring Copilot Backend Running',
    aiMode: aiConfig.getActiveMode()
  });
});

app.get('/api/health', (req, res) => {
  res.json({
    success: true,
    status: 'ok',
    database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
    aiMode: aiConfig.getActiveMode()
  });
});

app.use((req, res) => {
  return ApiResponse.error(res, `Route not found: ${req.originalUrl}`, 404);
});

app.use(errorHandler);

process.on('unhandledRejection', (reason) => {
  console.error('Unhandled Promise Rejection:', reason);
});

const PORT = process.env.PORT || 5000;
if (require.main === module) {
  connectDB();
  app.listen(PORT, () => console.log(`Server running on port ${PORT} (AI mode: ${aiConfig.getActiveMode()})`));
}

module.exports = app;