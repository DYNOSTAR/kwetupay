const express = require('express');
const { 
  getAvailableProperties,
  createProperty,
  getMyProperties,
  toggleAvailability,
  getPropertyById,
  updateProperty,
  deleteProperty,
  getPropertyUnits,
  createUnit,
  updateUnit
} = require('../controllers/propertyController');
const { authenticateToken, authorizeRoles } = require('../middleware/auth');
const { upload, uploadImage } = require('../controllers/uploadController');

const { validatePropertyCreation } = require('../middleware/validation');

const router = express.Router();

// Property routes
router.get('/available', authenticateToken, getAvailableProperties);
router.post('/', authenticateToken, authorizeRoles('landlord'), validatePropertyCreation, createProperty);
router.get('/my-properties', authenticateToken, authorizeRoles('landlord'), getMyProperties);
router.put('/:propertyId/toggle-availability', authenticateToken, authorizeRoles('landlord'), toggleAvailability);
router.get('/:propertyId', authenticateToken, getPropertyById);
router.put('/:propertyId', authenticateToken, authorizeRoles('landlord'), updateProperty);
router.delete('/:propertyId', authenticateToken, authorizeRoles('landlord'), deleteProperty);

// Unit management routes
router.get('/:propertyId/units', authenticateToken, authorizeRoles('landlord'), getPropertyUnits);
router.post('/:propertyId/units', authenticateToken, authorizeRoles('landlord'), createUnit);
router.put('/units/:unitId', authenticateToken, authorizeRoles('landlord'), updateUnit);

// FIXED: Changed 'auth' to 'authenticateToken'
router.post('/upload-image', authenticateToken, upload.single('image'), uploadImage);

module.exports = router;