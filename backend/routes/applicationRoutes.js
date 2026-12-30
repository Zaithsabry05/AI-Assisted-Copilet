// PB12 & PB13: CV upload validation and candidate application submission
// PB22-PB25: HR view ranked candidates, review evidence, and manual shortlist/reject decisions
const express = require('express');
const router = express.Router();
const {
  submitApplication,
  getApplications,
  getMyApplications,
  getApplicationById,
  downloadApplicationCV,
  updateApplicationStatus,
  deleteApplication
} = require('../controllers/applicationController');
const { uploadSingleCV } = require('../middleware/uploadMiddleware');
const { validateApplication, validateApplicationStatus } = require('../validators/applicationValidator');
const { protect } = require('../middleware/authMiddleware');
const { authorizeRoles } = require('../middleware/roleMiddleware');

// Sprint 1: CV upload requires a logged-in candidate account (no upload before login)
router.post('/', protect, authorizeRoles('Candidate'), uploadSingleCV, validateApplication, submitApplication);
router.get('/my', protect, authorizeRoles('Candidate'), getMyApplications);
router.get('/', protect, authorizeRoles('HR'), getApplications);
router.get('/:id', protect, authorizeRoles('HR', 'Candidate'), getApplicationById);
router.get('/:id/cv', protect, authorizeRoles('HR', 'Candidate'), downloadApplicationCV);
router.put('/:id/status', protect, authorizeRoles('HR'), validateApplicationStatus, updateApplicationStatus);
router.delete('/:id', protect, authorizeRoles('HR', 'Candidate'), deleteApplication);

module.exports = router;