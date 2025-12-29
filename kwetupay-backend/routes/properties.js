const express = require('express');
<<<<<<< HEAD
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
=======
const { query, getClient } = require('../config/database');
const { authenticateToken, authorizeRoles } = require('../middleware/auth');
>>>>>>> 7da3850ae4b6eb9cf0a8e7b68f018ba345946c1d
const { validatePropertyCreation } = require('../middleware/validation');

const router = express.Router();

<<<<<<< HEAD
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
=======
/**
 * 🛠️ Helper function to safely handle JSON fields
 */
const safeJSON = (data) => {
  if (typeof data === 'string') {
    try {
      return JSON.parse(data);
    } catch {
      return {};
    }
  }
  return data || {};
};

/**
 * 🏘️ Get all available properties (Tenants & Landlords)
 */
router.get('/available', authenticateToken, async (req, res) => {
  try {
    const { city, min_price, max_price, property_type } = req.query;

    let baseQuery = `
      SELECT 
        p.property_id, p.landlord_id, p.title, p.description, p.property_type, 
        p.rent_amount, p.currency, p.bedrooms, p.bathrooms, p.area_sqft,
        p.address, p.city, p.neighborhood, p.latitude, p.longitude, 
        p.amenities, p.images, p.is_available, p.created_at,
        u.first_name as landlord_name, u.phone_number as landlord_phone,
        u.email as landlord_email
      FROM properties p
      JOIN users u ON p.landlord_id = u.user_id
      WHERE p.is_available = true
    `;

    const queryParams = [];
    let paramCount = 0;

    if (city) {
      baseQuery += ` AND p.city ILIKE $${++paramCount}`;
      queryParams.push(`%${city}%`);
    }

    if (property_type) {
      baseQuery += ` AND p.property_type = $${++paramCount}`;
      queryParams.push(property_type);
    }

    if (min_price) {
      baseQuery += ` AND p.rent_amount >= $${++paramCount}`;
      queryParams.push(parseFloat(min_price));
    }

    if (max_price) {
      baseQuery += ` AND p.rent_amount <= $${++paramCount}`;
      queryParams.push(parseFloat(max_price));
    }

    baseQuery += ' ORDER BY p.created_at DESC';

    const result = await query(baseQuery, queryParams);

    const properties = result.rows.map((property) => ({
      ...property,
      amenities: safeJSON(property.amenities),
      images: safeJSON(property.images),
    }));

    res.json({
      status: 'success',
      data: { properties, count: properties.length },
    });
  } catch (error) {
    console.error('Properties fetch error:', error);
    res.status(500).json({ status: 'error', message: 'Internal server error' });
  }
});

/**
 * 🏗️ Create new property (Landlords only)
 */
router.post(
  '/',
  authenticateToken,
  authorizeRoles('landlord'),
  validatePropertyCreation,
  async (req, res) => {
    const client = await getClient();
    try {
      await client.query('BEGIN');

      const {
        title,
        description,
        property_type,
        rent_amount,
        currency,
        bedrooms,
        bathrooms,
        area_sqft,
        address,
        city,
        neighborhood,
        latitude,
        longitude,
        amenities,
      } = req.body;

      const propertyResult = await client.query(
        `
        INSERT INTO properties (
          landlord_id, title, description, property_type, rent_amount, currency,
          bedrooms, bathrooms, area_sqft, address, city, neighborhood,
          latitude, longitude, amenities
        ) VALUES (
          $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15
        )
        RETURNING *
        `,
        [
          req.user.user_id,
          title,
          description,
          property_type,
          rent_amount,
          currency || 'KES',
          bedrooms,
          bathrooms,
          area_sqft,
          address,
          city,
          neighborhood,
          latitude,
          longitude,
          amenities ? JSON.stringify(amenities) : null,
        ]
      );

      await client.query('COMMIT');

      const property = propertyResult.rows[0];
      property.amenities = safeJSON(property.amenities);
      property.images = safeJSON(property.images);

      res.status(201).json({
        status: 'success',
        message: 'Property created successfully',
        data: { property },
      });
    } catch (error) {
      await client.query('ROLLBACK');
      console.error('Property creation error:', error);
      res
        .status(500)
        .json({ status: 'error', message: 'Internal server error during property creation' });
    } finally {
      client.release();
    }
  }
);

/**
 * 🧱 Get landlord’s own properties
 */
router.get(
  '/my-properties',
  authenticateToken,
  authorizeRoles('landlord'),
  async (req, res) => {
    try {
      const result = await query(
        `
        SELECT 
          property_id, title, property_type, rent_amount, currency,
          bedrooms, bathrooms, area_sqft, address, city, neighborhood,
          amenities, images, is_available, created_at
        FROM properties 
        WHERE landlord_id = $1 
        ORDER BY created_at DESC
        `,
        [req.user.user_id]
      );

      const properties = result.rows.map((property) => ({
        ...property,
        amenities: safeJSON(property.amenities),
        images: safeJSON(property.images),
      }));

      res.json({
        status: 'success',
        data: { properties, count: properties.length },
      });
    } catch (error) {
      console.error('My properties fetch error:', error);
      res.status(500).json({ status: 'error', message: 'Internal server error' });
    }
  }
);

/**
 * 🔁 Toggle property availability
 */
router.put(
  '/:propertyId/toggle-availability',
  authenticateToken,
  authorizeRoles('landlord'),
  async (req, res) => {
    try {
      const { propertyId } = req.params;

      const propertyCheck = await query(
        'SELECT property_id, is_available FROM properties WHERE property_id = $1 AND landlord_id = $2',
        [propertyId, req.user.user_id]
      );

      if (propertyCheck.rows.length === 0) {
        return res
          .status(404)
          .json({ status: 'error', message: 'Property not found or access denied' });
      }

      const currentStatus = propertyCheck.rows[0].is_available;

      const result = await query(
        `
        UPDATE properties 
        SET is_available = $1, updated_at = NOW() 
        WHERE property_id = $2 
        RETURNING property_id, title, is_available
        `,
        [!currentStatus, propertyId]
      );

      res.json({
        status: 'success',
        message: `Property ${!currentStatus ? 'marked as available' : 'marked as rented'}`,
        data: { property: result.rows[0] },
      });
    } catch (error) {
      console.error('Toggle availability error:', error);
      res.status(500).json({ status: 'error', message: 'Internal server error' });
    }
  }
);

/**
 * 🏠 Get single property details
 */
router.get('/:propertyId', authenticateToken, async (req, res) => {
  try {
    const { propertyId } = req.params;

    const result = await query(
      `
      SELECT 
        p.property_id, p.landlord_id, p.title, p.description, p.property_type, 
        p.rent_amount, p.currency, p.bedrooms, p.bathrooms, p.area_sqft,
        p.address, p.city, p.neighborhood, p.latitude, p.longitude, 
        p.amenities, p.images, p.is_available, p.created_at,
        u.first_name as landlord_name, u.phone_number as landlord_phone,
        u.email as landlord_email
      FROM properties p
      JOIN users u ON p.landlord_id = u.user_id
      WHERE p.property_id = $1
      `,
      [propertyId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ status: 'error', message: 'Property not found' });
    }

    const property = result.rows[0];
    property.amenities = safeJSON(property.amenities);
    property.images = safeJSON(property.images);

    res.json({ status: 'success', data: { property } });
  } catch (error) {
    console.error('Property fetch error:', error);
    res.status(500).json({ status: 'error', message: 'Internal server error' });
  }
});

module.exports = router;
>>>>>>> 7da3850ae4b6eb9cf0a8e7b68f018ba345946c1d
