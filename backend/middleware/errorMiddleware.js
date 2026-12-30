const fs = require('fs');
const path = require('path');

const errorHandler = (err, req, res, next) => {
  let statusCode = err.statusCode || err.status || 500;
  let message = err.message || 'Internal Server Error';

  if (err.type === 'entity.parse.failed' || (err instanceof SyntaxError && statusCode === 400 && 'body' in err)) {
    statusCode = 400;
    message = 'Invalid JSON payload';
  } else if (err.name === 'CastError') {
    statusCode = 400;
    message = `Invalid identifier for ${err.path}`;
  } else if (err.name === 'ValidationError') {
    statusCode = 400;
    message = Object.values(err.errors).map((e) => e.message).join(', ');
  } else if (err.code === 11000) {
    statusCode = 409;
    const field = Object.keys(err.keyPattern || {})[0] || 'field';
    message = `Duplicate value provided for ${field}`;
  } else if (err.name === 'MulterError') {
    statusCode = 400;
    message = err.code === 'LIMIT_FILE_SIZE' ? 'CV file exceeds the 5MB size limit' : err.message;
  } else if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
    statusCode = 401;
    message = 'Token invalid or expired';
  }

  const logMsg = `[${new Date().toISOString()}] ${req.method} ${req.originalUrl} (${statusCode}) - ${message}\n`;

  try {
    const logDir = path.join(__dirname, '../logs');
    if (!fs.existsSync(logDir)) fs.mkdirSync(logDir, { recursive: true });
    fs.appendFileSync(path.join(logDir, 'error.log'), logMsg);
  } catch (logErr) {
    console.error('Failed to write error log:', logErr.message);
  }

  res.status(statusCode).json({
    success: false,
    message,
    errors: null
  });
};

module.exports = errorHandler;