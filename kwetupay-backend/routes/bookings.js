const express = require('express');
const { query, getClient } = require('../config/database');
const { authenticateToken, authorizeRoles } = require('../middleware/auth');
<<<<<<< HEAD
const { emitToUser } = require('../services/socketService');

const router = express.Router();

// Input validation middleware
const validateBookingId = (req, res, next) => {
  const { bookingId } = req.params;
  if (bookingId && isNaN(parseInt(bookingId))) {
    return res.status(400).json({
      status: 'error',
      message: 'Invalid booking ID. Must be a valid number.'
    });
  }
  next();
};

// Debug middleware
router.use((req, res, next) => {
  console.log('📨 Booking route hit:', req.method, req.originalUrl);
  next();
});

// Get landlord's booking requests
router.get('/landlord/bookings', authenticateToken, authorizeRoles('landlord'), async (req, res) => {
  try {
    console.log('🏠 Fetching ALL landlord bookings for user:', req.user.user_id);
    
    const result = await query(
      `SELECT 
        b.booking_id, b.property_id, b.tenant_id, b.start_date, b.end_date,
        b.total_rent, b.booking_status, b.special_terms, b.created_at,
        p.title as property_title, p.address, p.city, p.property_type,
        u.first_name as tenant_name, u.last_name as tenant_last_name,
        u.email as tenant_email, u.phone_number as tenant_phone,
        pu.unit_number, pu.unit_type,
        COUNT(*) OVER() as total_count
       FROM bookings b
       JOIN properties p ON b.property_id = p.property_id
       JOIN users u ON b.tenant_id = u.user_id
       LEFT JOIN property_units pu ON b.unit_id = pu.unit_id
       WHERE p.landlord_id = $1
       ORDER BY b.created_at DESC`,
      [req.user.user_id]
    );

    const bookings = result.rows.map(booking => ({
      ...booking,
      total_count: parseInt(booking.total_count) || result.rows.length
    }));

    res.json({
      status: 'success',
      data: {
        bookings: bookings.map(({ total_count, ...booking }) => booking),
        count: bookings.length,
        total_count: bookings.length > 0 ? bookings[0].total_count : 0
      }
    });

  } catch (error) {
    console.error('Landlord bookings fetch error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Internal server error fetching bookings'
    });
  }
});

// Get landlord pending requests
router.get('/landlord-requests', authenticateToken, authorizeRoles('landlord'), async (req, res) => {
  try {
    console.log('📋 Fetching landlord requests for user:', req.user.user_id);
    
    const result = await query(
      `SELECT 
        b.booking_id, b.property_id, b.tenant_id, b.start_date, b.end_date,
        b.total_rent, b.booking_status, b.special_terms, b.created_at,
        p.title as property_title, p.address, p.city, p.property_type,
        u.first_name as tenant_name, u.last_name as tenant_last_name,
        u.email as tenant_email, u.phone_number as tenant_phone,
        pu.unit_number, pu.unit_type,
        COUNT(*) OVER() as total_count
       FROM bookings b
       JOIN properties p ON b.property_id = p.property_id
       JOIN users u ON b.tenant_id = u.user_id
       LEFT JOIN property_units pu ON b.unit_id = pu.unit_id
       WHERE p.landlord_id = $1 AND b.booking_status = 'pending'
       ORDER BY b.created_at DESC`,
      [req.user.user_id]
    );

    if (result.rows.length === 0) {
      return res.json({
        status: 'success',
        data: {
          bookings: [],
          count: 0,
          total_count: 0
        }
      });
    }

    const bookings = result.rows.map(booking => ({
      ...booking,
      total_count: parseInt(booking.total_count) || result.rows.length
    }));

    res.json({
      status: 'success',
      data: {
        bookings: bookings.map(({ total_count, ...booking }) => booking),
        count: bookings.length,
        total_count: bookings.length > 0 ? bookings[0].total_count : 0
      }
    });

  } catch (error) {
    console.error('Landlord requests fetch error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Internal server error fetching landlord requests'
    });
  }
});

// Get tenant's booking requests
router.get('/my-bookings', authenticateToken, authorizeRoles('tenant'), async (req, res) => {
  try {
    const result = await query(
      `SELECT 
        b.booking_id, b.property_id, b.unit_id, b.start_date, b.end_date,
        b.total_rent, b.booking_status, b.special_terms, b.created_at,
        p.title as property_title, p.address, p.city, p.property_type,
        pu.unit_number, pu.unit_type,
        ld.first_name as landlord_name, ld.phone_number as landlord_phone,
        COUNT(*) OVER() as total_count
       FROM bookings b
       JOIN properties p ON b.property_id = p.property_id
       JOIN users ld ON p.landlord_id = ld.user_id
       LEFT JOIN property_units pu ON b.unit_id = pu.unit_id
       WHERE b.tenant_id = $1
       ORDER BY b.created_at DESC`,
      [req.user.user_id]
    );

    const bookings = result.rows.map(booking => ({
      ...booking,
      total_count: parseInt(booking.total_count) || 0
    }));

    res.json({
      status: 'success',
      data: {
        bookings: bookings.map(({ total_count, ...booking }) => booking),
        count: bookings.length,
        total_count: bookings.length > 0 ? bookings[0].total_count : 0
      }
    });

  } catch (error) {
    console.error('My bookings fetch error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Internal server error fetching my bookings'
    });
  }
});

// Create booking request
=======

const router = express.Router();

// Create booking request (Tenants only)
>>>>>>> 7da3850ae4b6eb9cf0a8e7b68f018ba345946c1d
router.post('/', authenticateToken, authorizeRoles('tenant'), async (req, res) => {
  const client = await getClient();
  
  try {
    await client.query('BEGIN');

<<<<<<< HEAD
    const { unit_id, property_id, start_date, end_date, total_rent, special_terms } = req.body;

    const propertyResult = await client.query(
      'SELECT landlord_id FROM properties WHERE property_id = $1',
      [property_id]
    );

    if (propertyResult.rows.length === 0) {
=======
    const { property_id, start_date, end_date, total_rent, special_terms } = req.body;

    // Validate property exists and is available
    const propertyCheck = await client.query(
      'SELECT property_id, landlord_id, rent_amount, is_available FROM properties WHERE property_id = $1',
      [property_id]
    );

    if (propertyCheck.rows.length === 0) {
>>>>>>> 7da3850ae4b6eb9cf0a8e7b68f018ba345946c1d
      await client.query('ROLLBACK');
      return res.status(404).json({
        status: 'error',
        message: 'Property not found'
      });
    }

<<<<<<< HEAD
    const landlord_id = propertyResult.rows[0].landlord_id;

    const bookingResult = await client.query(
      `INSERT INTO bookings (
        property_id, unit_id, tenant_id, landlord_id, start_date, end_date,
        total_rent, booking_status, special_terms
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      RETURNING *`,
      [
        property_id,
        unit_id,
        req.user.user_id,
        landlord_id,
        start_date,
        end_date,
        total_rent,
        'pending',
        special_terms || 'No special terms provided'
=======
    const property = propertyCheck.rows[0];

    if (!property.is_available) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        status: 'error',
        message: 'Property is not available for booking'
      });
    }

    // Check if property already has pending or approved booking
    const existingBooking = await client.query(
      `SELECT booking_id FROM bookings 
       WHERE property_id = $1 AND booking_status IN ('pending', 'approved')`,
      [property_id]
    );

    if (existingBooking.rows.length > 0) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        status: 'error',
        message: 'Property already has an active booking request'
      });
    }

    // Calculate total rent if not provided
    const calculatedRent = total_rent || property.rent_amount;

    // Create booking
    const bookingResult = await client.query(
      `INSERT INTO bookings (
        property_id, tenant_id, landlord_id, start_date, end_date,
        total_rent, booking_status, special_terms
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING *`,
      [
        property_id,
        req.user.user_id,
        property.landlord_id,
        start_date,
        end_date,
        calculatedRent,
        'pending',
        special_terms
>>>>>>> 7da3850ae4b6eb9cf0a8e7b68f018ba345946c1d
      ]
    );

    await client.query('COMMIT');

<<<<<<< HEAD
    const booking = bookingResult.rows[0];

    // Notify landlord
    emitToUser(landlord_id, 'booking:new', {
      booking: {
        ...booking,
        tenant_name: `${req.user.first_name} ${req.user.last_name}`,
        tenant_email: req.user.email,
        tenant_phone: req.user.phone_number
      }
    });

    res.status(201).json({
      status: 'success',
      message: 'Booking request submitted successfully',
      data: {
        booking
=======
    res.status(201).json({
      status: 'success',
      message: 'Booking request sent successfully',
      data: {
        booking: bookingResult.rows[0]
>>>>>>> 7da3850ae4b6eb9cf0a8e7b68f018ba345946c1d
      }
    });

  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Booking creation error:', error);
    res.status(500).json({
      status: 'error',
<<<<<<< HEAD
      message: 'Internal server error creating booking'
=======
      message: 'Internal server error during booking creation'
>>>>>>> 7da3850ae4b6eb9cf0a8e7b68f018ba345946c1d
    });
  } finally {
    client.release();
  }
});

<<<<<<< HEAD
// Update booking status
router.put('/:bookingId/status', authenticateToken, authorizeRoles('landlord'), validateBookingId, async (req, res) => {
=======
// Get tenant's bookings
router.get('/my-bookings', authenticateToken, authorizeRoles('tenant'), async (req, res) => {
  try {
    const result = await query(
      `SELECT 
        b.booking_id, b.property_id, b.start_date, b.end_date, b.total_rent,
        b.booking_status, b.special_terms, b.created_at,
        p.title as property_title, p.address, p.city, p.property_type,
        p.images, p.rent_amount,
        u.first_name as landlord_name, u.phone_number as landlord_phone
       FROM bookings b
       JOIN properties p ON b.property_id = p.property_id
       JOIN users u ON b.landlord_id = u.user_id
       WHERE b.tenant_id = $1
       ORDER BY b.created_at DESC`,
      [req.user.user_id]
    );

    // Parse JSON fields
    const bookings = result.rows.map(booking => ({
      ...booking,
      images: booking.images || []
    }));

    res.json({
      status: 'success',
      data: {
        bookings,
        count: bookings.length
      }
    });

  } catch (error) {
    console.error('My bookings fetch error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Internal server error'
    });
  }
});

// Get landlord's booking requests
router.get('/landlord-requests', authenticateToken, authorizeRoles('landlord'), async (req, res) => {
  try {
    const result = await query(
      `SELECT 
        b.booking_id, b.property_id, b.tenant_id, b.start_date, b.end_date, 
        b.total_rent, b.booking_status, b.special_terms, b.created_at,
        p.title as property_title, p.address, p.city,
        u.first_name as tenant_name, u.phone_number as tenant_phone, u.email as tenant_email
       FROM bookings b
       JOIN properties p ON b.property_id = p.property_id
       JOIN users u ON b.tenant_id = u.user_id
       WHERE b.landlord_id = $1
       ORDER BY b.created_at DESC`,
      [req.user.user_id]
    );

    res.json({
      status: 'success',
      data: {
        bookings: result.rows,
        count: result.rows.length
      }
    });

  } catch (error) {
    console.error('Landlord bookings fetch error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Internal server error'
    });
  }
});

// Update booking status (Landlords only)
router.put('/:bookingId/status', authenticateToken, authorizeRoles('landlord'), async (req, res) => {
>>>>>>> 7da3850ae4b6eb9cf0a8e7b68f018ba345946c1d
  const client = await getClient();
  
  try {
    await client.query('BEGIN');

    const { bookingId } = req.params;
    const { status } = req.body;

<<<<<<< HEAD
    const validStatuses = ['pending', 'approved', 'rejected', 'cancelled'];
    if (!validStatuses.includes(status)) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        status: 'error',
        message: 'Invalid status. Must be: pending, approved, rejected, or cancelled'
      });
    }

    const bookingCheck = await client.query(
      `SELECT b.booking_id, b.tenant_id, b.landlord_id 
       FROM bookings b
       WHERE b.booking_id = $1 AND b.landlord_id = $2`,
      [parseInt(bookingId), req.user.user_id]
=======
    if (!['approved', 'rejected', 'cancelled'].includes(status)) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        status: 'error',
        message: 'Invalid status. Must be: approved, rejected, or cancelled'
      });
    }

    // Verify the booking belongs to the landlord
    const bookingCheck = await client.query(
      'SELECT booking_id, property_id, booking_status FROM bookings WHERE booking_id = $1 AND landlord_id = $2',
      [bookingId, req.user.user_id]
>>>>>>> 7da3850ae4b6eb9cf0a8e7b68f018ba345946c1d
    );

    if (bookingCheck.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({
        status: 'error',
        message: 'Booking not found or access denied'
      });
    }

    const booking = bookingCheck.rows[0];

<<<<<<< HEAD
    await client.query(
      'UPDATE bookings SET booking_status = $1, updated_at = NOW() WHERE booking_id = $2 RETURNING *',
      [status, parseInt(bookingId)]
    );

    await client.query('COMMIT');

    // Notify tenant
    emitToUser(booking.tenant_id, 'booking:updated', {
      booking_id: booking.booking_id,
      status: status,
      message: `Your booking request has been ${status}`
    });

    res.json({
      status: 'success',
      message: `Booking ${status} successfully`,
      data: {
        booking: bookingCheck.rows[0]
      }
    });
=======
    // Update booking status
    const bookingResult = await client.query(
      'UPDATE bookings SET booking_status = $1, updated_at = NOW() WHERE booking_id = $2 RETURNING *',
      [status, bookingId]
    );

    // If approved, mark property as unavailable and create lease
    if (status === 'approved') {
      // Mark property as unavailable
      await client.query(
        'UPDATE properties SET is_available = false, updated_at = NOW() WHERE property_id = $1',
        [booking.property_id]
      );

      // Create lease
      const leaseResult = await client.query(
        `INSERT INTO leases (
          booking_id, lease_number, start_date, end_date, monthly_rent, status
        ) VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING *`,
        [
          bookingId,
          `LEASE-${Date.now()}`,
          bookingResult.rows[0].start_date,
          bookingResult.rows[0].end_date,
          bookingResult.rows[0].total_rent,
          'active'
        ]
      );

      await client.query('COMMIT');

      res.json({
        status: 'success',
        message: 'Booking approved and lease created successfully',
        data: {
          booking: bookingResult.rows[0],
          lease: leaseResult.rows[0]
        }
      });
    } else {
      await client.query('COMMIT');

      res.json({
        status: 'success',
        message: `Booking ${status} successfully`,
        data: {
          booking: bookingResult.rows[0]
        }
      });
    }
>>>>>>> 7da3850ae4b6eb9cf0a8e7b68f018ba345946c1d

  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Booking status update error:', error);
    res.status(500).json({
      status: 'error',
<<<<<<< HEAD
      message: 'Internal server error updating booking status'
=======
      message: 'Internal server error'
>>>>>>> 7da3850ae4b6eb9cf0a8e7b68f018ba345946c1d
    });
  } finally {
    client.release();
  }
});

<<<<<<< HEAD
// Get booking by ID
router.get('/:bookingId', authenticateToken, validateBookingId, async (req, res) => {
  try {
    const { bookingId } = req.params;

    const result = await query(
      `SELECT 
        b.*,
        p.title as property_title, p.address, p.city, p.property_type,
        u.first_name as tenant_name, u.last_name as tenant_last_name,
        u.email as tenant_email, u.phone_number as tenant_phone,
        pu.unit_number, pu.unit_type,
        ld.first_name as landlord_name, ld.phone_number as landlord_phone
       FROM bookings b
       JOIN properties p ON b.property_id = p.property_id
       JOIN users u ON b.tenant_id = u.user_id
       JOIN users ld ON b.landlord_id = ld.user_id
       LEFT JOIN property_units pu ON b.unit_id = pu.unit_id
       WHERE b.booking_id = $1 AND (b.tenant_id = $2 OR b.landlord_id = $2)`,
      [parseInt(bookingId), req.user.user_id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        status: 'error',
        message: 'Booking not found'
      });
    }

    res.json({
      status: 'success',
=======
// Cancel booking (Tenants only)
router.put('/:bookingId/cancel', authenticateToken, authorizeRoles('tenant'), async (req, res) => {
  try {
    const { bookingId } = req.params;

    // Verify the booking belongs to the tenant
    const bookingCheck = await query(
      'SELECT booking_id, booking_status FROM bookings WHERE booking_id = $1 AND tenant_id = $2',
      [bookingId, req.user.user_id]
    );

    if (bookingCheck.rows.length === 0) {
      return res.status(404).json({
        status: 'error',
        message: 'Booking not found or access denied'
      });
    }

    const booking = bookingCheck.rows[0];

    if (booking.booking_status !== 'pending') {
      return res.status(400).json({
        status: 'error',
        message: 'Only pending bookings can be cancelled'
      });
    }

    // Update booking status to cancelled
    const result = await query(
      'UPDATE bookings SET booking_status = $1, updated_at = NOW() WHERE booking_id = $2 RETURNING *',
      ['cancelled', bookingId]
    );

    res.json({
      status: 'success',
      message: 'Booking cancelled successfully',
>>>>>>> 7da3850ae4b6eb9cf0a8e7b68f018ba345946c1d
      data: {
        booking: result.rows[0]
      }
    });

  } catch (error) {
<<<<<<< HEAD
    console.error('Booking fetch error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Internal server error fetching booking'
=======
    console.error('Booking cancellation error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Internal server error'
>>>>>>> 7da3850ae4b6eb9cf0a8e7b68f018ba345946c1d
    });
  }
});

module.exports = router;