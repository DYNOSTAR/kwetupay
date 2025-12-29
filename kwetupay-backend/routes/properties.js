const express = require('express');
const { 
  getAvailableProperties,
  getAvailablePropertiesWithUnits,
  getAvailableUnitsByProperty,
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
router.get('/tenant/available', authenticateToken, authorizeRoles(['tenant', 'landlord', 'admin']), getAvailablePropertiesWithUnits);
router.get('/:propertyId/units/available', authenticateToken, authorizeRoles(['tenant', 'landlord', 'admin']), getAvailableUnitsByProperty);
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

// Image upload route
router.post('/upload-image', authenticateToken, upload.single('image'), uploadImage);

// Add this route for saved properties
router.get('/saved', authenticateToken, async (req, res) => {
  try {
    // Return empty array for now, or implement saved properties logic
    res.json({
      status: 'success',
      data: {
        properties: [],
        count: 0
      }
    });
  } catch (error) {
    console.error('Saved properties fetch error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Internal server error fetching saved properties'
    });
  }
});

module.exports = router;