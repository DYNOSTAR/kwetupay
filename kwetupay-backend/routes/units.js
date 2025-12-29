const express = require('express');
const router = express.Router();
const unitController = require('../controllers/unitController');
const { auth } = require('../middleware/auth');

// All routes require authentication
router.use(auth);

router.get('/property/:propertyId', unitController.getPropertyUnits);
router.post('/property/:propertyId', unitController.createUnit);
router.patch('/:unitId', unitController.updateUnit);
router.delete('/:unitId', unitController.deleteUnit);

module.exports = router;