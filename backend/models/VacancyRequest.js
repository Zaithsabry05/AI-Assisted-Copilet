const mongoose = require('mongoose');

const vacancyRequestSchema = new mongoose.Schema(
  {
    roleTitle: { type: String, required: true, trim: true },
    department: { type: String, required: true, trim: true },
    requirementDescription: { type: String, required: true, trim: true, minlength: 10 },
    location: { type: String, default: 'Colombo / Hybrid', trim: true },
    employmentType: {
      type: String,
      enum: ['Full-Time', 'Part-Time', 'Contract', 'Internship'],
      default: 'Full-Time'
    },
    experienceYears: { type: Number, default: 0, min: 0 },
    salaryRange: { type: String, default: 'Competitive', trim: true },
    status: {
      type: String,
      enum: ['Submitted', 'DraftGenerated', 'VacancyCreated'],
      default: 'Submitted'
    },
    aiDraft: { type: mongoose.Schema.Types.Mixed, default: null },
    requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    vacancyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Vacancy', default: null }
  },
  { timestamps: true }
);

vacancyRequestSchema.index({ department: 1, status: 1, createdAt: -1 });

module.exports = mongoose.model('VacancyRequest', vacancyRequestSchema);
