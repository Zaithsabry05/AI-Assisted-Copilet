const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const User = require('../models/User');
const ApiResponse = require('../utils/apiResponse');

const resolveUserFromToken = async (token) => {
  const decoded = jwt.verify(token, process.env.JWT_SECRET);
  if (mongoose.connection.readyState === 1 && decoded?.id) {
    const dbUser = await User.findById(decoded.id).select('isActive role email name department');
    if (!dbUser) {
      const err = new Error('User account no longer exists');
      err.statusCode = 401;
      throw err;
    }
    if (dbUser.isActive === false) {
      const err = new Error('Account is deactivated. Contact administrator.');
      err.statusCode = 403;
      throw err;
    }
    return {
      ...decoded,
      id: dbUser._id.toString(),
      role: dbUser.role,
      email: dbUser.email,
      name: dbUser.name,
      department: (dbUser.department || '').trim()
    };
  }
  return {
    ...decoded,
    department: (decoded?.department || '').trim()
  };
};

const protect = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return ApiResponse.error(res, 'Not authorized, no token provided', 401);
  }

  try {
    const token = authHeader.split(' ')[1];
    req.user = await resolveUserFromToken(token);
    next();
  } catch (error) {
    const status = error.statusCode || 401;
    const message = error.statusCode ? error.message : 'Token invalid or expired';
    return ApiResponse.error(res, message, status);
  }
};

const optionalProtect = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    try {
      const token = authHeader.split(' ')[1];
      req.user = await resolveUserFromToken(token);
    } catch (error) {
      req.user = null;
    }
  }
  next();
};

module.exports = { protect, optionalProtect };