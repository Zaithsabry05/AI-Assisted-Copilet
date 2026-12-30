const mongoose = require('mongoose');

const passwordResetRequestSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    userName: { type: String, required: true, trim: true },
    userEmail: { type: String, required: true, lowercase: true, trim: true },
    userRole: {
      type: String,
      enum: ['Admin', 'HR', 'DepartmentLead', 'Candidate'],
      required: true
    },
    userDepartment: { type: String, default: '', trim: true },
    reason: { type: String, default: '', trim: true, maxlength: 500 },
    status: {
      type: String,
      enum: ['Pending', 'Completed', 'Rejected'],
      default: 'Pending'
    },
    handledBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    handledAt: { type: Date, default: null },
    adminNotes: { type: String, default: '', trim: true, maxlength: 500 },
    emailDeliveryStatus: {
      type: String,
      enum: ['NotSent', 'Sent', 'MockSent', 'Failed'],
      default: 'NotSent'
    }
  },
  { timestamps: true }
);

passwordResetRequestSchema.index({ status: 1, createdAt: -1 });
passwordResetRequestSchema.index({ userId: 1, status: 1 });

module.exports = mongoose.model('PasswordResetRequest', passwordResetRequestSchema);
