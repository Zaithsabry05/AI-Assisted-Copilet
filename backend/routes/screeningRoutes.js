// PB19-PB21: Calculate candidate matching score, rank candidates, and show evidence/explanations
const express = require('express');
const router = express.Router();
const {
  rescreenApplication,
  getRankedCandidatesByVacancy,
  batchScreenVacancy
} = require('../controllers/screeningController');
const { protect } = require('../middleware/authMiddleware');
const { authorizeRoles } = require('../middleware/roleMiddleware');

router.post('/rescreen/:applicationId', protect, authorizeRoles('HR'), rescreenApplication);
router.get('/vacancy/:vacancyId', protect, authorizeRoles('HR'), getRankedCandidatesByVacancy);
router.post('/batch/:vacancyId', protect, authorizeRoles('HR'), batchScreenVacancy);

module.exports = router;