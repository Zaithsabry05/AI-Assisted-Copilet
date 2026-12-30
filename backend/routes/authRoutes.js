const express = require('express');
const router = express.Router();
const {
  register,
  createStaffUser,
  login,
  getProfile,
  updateProfile,
  forgotPassword,
  resetPassword,
  getPasswordResetRequests,
  completePasswordResetRequest,
  rejectPasswordResetRequest,
  deletePasswordResetRequest,
  adminResetUserPassword,
  getUsers,
  updateStaffUser,
  deleteUser,
  changePassword
} = require('../controllers/authController');
const {
  validateRegister,
  validateLogin,
  validateForgotPassword,
  validateResetPassword,
  validateAdminResetPassword
} = require('../validators/authValidator');
const { protect } = require('../middleware/authMiddleware');
const { authorizeRoles } = require('../middleware/roleMiddleware');

router.post('/register', validateRegister, register);
router.post('/login', validateLogin, login);
router.post('/forgot-password', validateForgotPassword, forgotPassword);
router.post('/reset-password', validateResetPassword, resetPassword);

router.get('/profile', protect, getProfile);
router.get('/me', protect, getProfile);
router.put('/profile', protect, updateProfile);
router.put('/change-password', protect, changePassword);

router.get('/users', protect, authorizeRoles('Admin'), getUsers);
router.post('/users', protect, authorizeRoles('Admin'), validateRegister, createStaffUser);
router.put('/users/:id', protect, authorizeRoles('Admin'), updateStaffUser);
router.delete('/users/:id', protect, authorizeRoles('Admin'), deleteUser);
router.post('/users/:id/reset-password', protect, authorizeRoles('Admin'), validateAdminResetPassword, adminResetUserPassword);

router.get('/password-reset-requests', protect, authorizeRoles('Admin'), getPasswordResetRequests);
router.post('/password-reset-requests/:id/complete', protect, authorizeRoles('Admin'), validateAdminResetPassword, completePasswordResetRequest);
router.post('/password-reset-requests/:id/reject', protect, authorizeRoles('Admin'), rejectPasswordResetRequest);
router.delete('/password-reset-requests/:id', protect, authorizeRoles('Admin'), deletePasswordResetRequest);

module.exports = router;