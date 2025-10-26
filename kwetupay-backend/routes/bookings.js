const express = require('express');
const { query, getClient } = require('../config/database');
const { authenticateToken, authorizeRoles } = require('../middleware/auth');

const router = express.Router();

// Create booking request (Tenants only)
router.post('/', authenticateToken, authorizeRoles('tenant'), async (req, res) => {
  const client = await getClient();
  
  try {
    await client.query('BEGIN');

    const { property_id, start_date, end_date, total_rent, special_terms } = req.body;

    // Validate property exists and is available
    const propertyCheck = await client.query(
      'SELECT property_id, landlord_id, rent_amount, is_available FROM properties WHERE property_id = $1',
      [property_id]
    );

    if (propertyCheck.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({
        status: 'error',
        message: 'Property not found'
      });
    }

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
      ]
    );

    await client.query('COMMIT');

    res.status(201).json({
      status: 'success',
      message: 'Booking request sent successfully',
      data: {
        booking: bookingResult.rows[0]
      }
    });

  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Booking creation error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Internal server error during booking creation'
    });
  } finally {
    client.release();
  }
});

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
  const client = await getClient();
  
  try {
    await client.query('BEGIN');

    const { bookingId } = req.params;
    const { status } = req.body;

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
    );

    if (bookingCheck.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({
        status: 'error',
        message: 'Booking not found or access denied'
      });
    }

    const booking = bookingCheck.rows[0];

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

  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Booking status update error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Internal server error'
    });
  } finally {
    client.release();
  }
});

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
      data: {
        booking: result.rows[0]
      }
    });

  } catch (error) {
    console.error('Booking cancellation error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Internal server error'
    });
  }
});

module.exports = router;