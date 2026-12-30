// PB01: Vacancy creation feature
// PB05: Update existing vacancy feature
// PB07: Approve submitted vacancy
// PB08: Reject submitted vacancy
// PB09: Publish approved vacancy
const express = require('express');
const router = express.Router();
const {
  generateVacancyAI,
  createVacancy,
  getVacancies,
  getVacancyById,
  updateVacancy,
  updateVacancyStatus,
  deleteVacancy,
  permanentDeleteVacancy
} = require('../controllers/vacancyController');
const { validateVacancy, validateVacancyStatus } = require('../validators/vacancyValidator');
const { protect, optionalProtect } = require('../middleware/authMiddleware');
const { authorizeRoles } = require('../middleware/roleMiddleware');

router.post('/generate-ai', protect, authorizeRoles('HR'), generateVacancyAI);
router.post('/', protect, authorizeRoles('HR'), validateVacancy, createVacancy);
router.get('/', optionalProtect, getVacancies);
router.get('/:id', optionalProtect, getVacancyById);
router.put('/:id', protect, authorizeRoles('HR', 'DepartmentLead'), updateVacancy);
router.put('/:id/status', protect, authorizeRoles('HR', 'DepartmentLead'), validateVacancyStatus, updateVacancyStatus);
router.delete('/:id/permanent', protect, authorizeRoles('HR'), permanentDeleteVacancy);
router.delete('/:id', protect, authorizeRoles('HR'), deleteVacancy);

module.exports = router;