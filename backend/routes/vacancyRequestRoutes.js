const express = require('express');
const router = express.Router();
const {
  createVacancyRequest,
  getVacancyRequests,
  getVacancyRequestById,
  generateDraftForRequest,
  deleteVacancyRequest
} = require('../controllers/vacancyRequestController');
const { protect } = require('../middleware/authMiddleware');
const { authorizeRoles } = require('../middleware/roleMiddleware');

router.post('/', protect, authorizeRoles('DepartmentLead'), createVacancyRequest);
router.get('/', protect, authorizeRoles('DepartmentLead', 'HR'), getVacancyRequests);
router.get('/:id', protect, authorizeRoles('DepartmentLead', 'HR'), getVacancyRequestById);
router.post('/:id/generate', protect, authorizeRoles('HR'), generateDraftForRequest);
router.delete('/:id', protect, authorizeRoles('DepartmentLead', 'HR'), deleteVacancyRequest);

module.exports = router;
