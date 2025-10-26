const express = require('express');
const { query, getClient } = require('../config/database');
const { authenticateToken, authorizeRoles } = require('../middleware/auth');
const { validateBookingCreation } = require('../middleware/validation');

const router = express.Router();

// Create booking request for a UNIT (Tenants only)
router.post('/', authenticateToken, authorizeRoles('tenant'), validateBookingCreation, async (req, res) => {
  const client = await getClient();
  
  try {
    await client.query('BEGIN');

    const { unit_id, start_date, end_date, total_rent, special_terms } = req.body;

    // Validate unit exists and is available
    const unitCheck = await client.query(
      `SELECT u.unit_id, u.property_id, u.status, u.rent_amount,
              p.landlord_id, p.title as property_title
       FROM property_units u
       JOIN properties p ON u.property_id = p.property_id
       WHERE u.unit_id = $1`,
      [unit_id]
    );

    if (unitCheck.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({
        status: 'error',
        message: 'Unit not found'
      });
    }

    const unit = unitCheck.rows[0];

    if (unit.status !== 'available') {
      await client.query('ROLLBACK');
      return res.status(400).json({
        status: 'error',
        message: 'Unit is not available for booking'
      });
    }

    // Check if unit already has pending or approved booking
    const existingBooking = await client.query(
      `SELECT booking_id FROM bookings 
       WHERE unit_id = $1 AND booking_status IN ('pending', 'approved')`,
      [unit_id]
    );

    if (existingBooking.rows.length > 0) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        status: 'error',
        message: 'Unit already has an active booking request'
      });
    }

    // Calculate total rent if not provided
    const calculatedRent = total_rent || unit.rent_amount;

    // Create booking for the UNIT
    const bookingResult = await client.query(
      `INSERT INTO bookings (
        unit_id, property_id, tenant_id, landlord_id, start_date, end_date,
        total_rent, booking_status, special_terms
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      RETURNING *`,
      [
        unit_id,
        unit.property_id,
        req.user.user_id,
        unit.landlord_id,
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

// Get tenant's bookings (showing unit details)
router.get('/my-bookings', authenticateToken, authorizeRoles('tenant'), async (req, res) => {
  try {
    const result = await query(
      `SELECT 
        b.booking_id, b.unit_id, b.property_id, b.start_date, b.end_date, b.total_rent,
        b.booking_status, b.special_terms, b.created_at,
        u.unit_number, u.unit_type, u.specifications,
        p.title as property_title, p.address, p.city, p.property_type,
        p.images,
        l.first_name as landlord_name, l.phone_number as landlord_phone
       FROM bookings b
       JOIN property_units u ON b.unit_id = u.unit_id
       JOIN properties p ON b.property_id = p.property_id
       JOIN users l ON b.landlord_id = l.user_id
       WHERE b.tenant_id = $1
       ORDER BY b.created_at DESC`,
      [req.user.user_id]
    );

    // Parse JSON fields
    const bookings = result.rows.map(booking => ({
      ...booking,
      images: booking.images || [],
      specifications: booking.specifications || {}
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

// Get landlord's booking requests for their units
router.get('/landlord-requests', authenticateToken, authorizeRoles('landlord'), async (req, res) => {
  try {
    const result = await query(
      `SELECT 
        b.booking_id, b.unit_id, b.property_id, b.tenant_id, b.start_date, b.end_date, 
        b.total_rent, b.booking_status, b.special_terms, b.created_at,
        u.unit_number, u.unit_type, u.specifications,
        p.title as property_title, p.address, p.city,
        t.first_name as tenant_name, t.phone_number as tenant_phone, t.email as tenant_email
       FROM bookings b
       JOIN property_units u ON b.unit_id = u.unit_id
       JOIN properties p ON b.property_id = p.property_id
       JOIN users t ON b.tenant_id = t.user_id
       WHERE b.landlord_id = $1
       ORDER BY b.created_at DESC`,
      [req.user.user_id]
    );

    const bookings = result.rows.map(booking => ({
      ...booking,
      specifications: booking.specifications || {}
    }));

    res.json({
      status: 'success',
      data: {
        bookings,
        count: bookings.length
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

// Update booking status (Landlords only) - Now updates unit status too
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
      `SELECT b.booking_id, b.unit_id, b.property_id, b.booking_status 
       FROM bookings b
       WHERE b.booking_id = $1 AND b.landlord_id = $2`,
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

    // Update unit status based on booking status
    let unitStatus = 'available';
    if (status === 'approved') {
      unitStatus = 'occupied';
    } else if (status === 'rejected' || status === 'cancelled') {
      unitStatus = 'available';
    }

    await client.query(
      'UPDATE property_units SET status = $1, updated_at = NOW() WHERE unit_id = $2',
      [unitStatus, booking.unit_id]
    );

    // If approved, create lease
    if (status === 'approved') {
      const leaseResult = await client.query(
        `INSERT INTO leases (
          booking_id, unit_id, lease_number, start_date, end_date, monthly_rent, status
        ) VALUES ($1, $2, $3, $4, $5, $6, $7)
        RETURNING *`,
        [
          bookingId,
          booking.unit_id,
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
          lease: leaseResult.rows[0],
          unit_status: unitStatus
        }
      });
    } else {
      await client.query('COMMIT');

      res.json({
        status: 'success',
        message: `Booking ${status} successfully`,
        data: {
          booking: bookingResult.rows[0],
          unit_status: unitStatus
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
  const client = await getClient();
  
  try {
    await client.query('BEGIN');

    const { bookingId } = req.params;

    // Verify the booking belongs to the tenant
    const bookingCheck = await client.query(
      'SELECT booking_id, unit_id, booking_status FROM bookings WHERE booking_id = $1 AND tenant_id = $2',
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

    if (booking.booking_status !== 'pending') {
      await client.query('ROLLBACK');
      return res.status(400).json({
        status: 'error',
        message: 'Only pending bookings can be cancelled'
      });
    }

    // Update booking status to cancelled
    const result = await client.query(
      'UPDATE bookings SET booking_status = $1, updated_at = NOW() WHERE booking_id = $2 RETURNING *',
      ['cancelled', bookingId]
    );

    // Mark unit as available again
    await client.query(
      'UPDATE property_units SET status = $1, updated_at = NOW() WHERE unit_id = $2',
      ['available', booking.unit_id]
    );

    await client.query('COMMIT');

    res.json({
      status: 'success',
      message: 'Booking cancelled successfully',
      data: {
        booking: result.rows[0]
      }
    });

  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Booking cancellation error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Internal server error'
    });
  } finally {
    client.release();
  }
});

module.exports = router;