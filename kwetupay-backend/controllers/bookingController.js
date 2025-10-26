const db = require('../config/database');
const { sendNotification } = require('../utils/helpers');

// Create a new booking
exports.createBooking = async (req, res) => {
  try {
    const { property_id, start_date, end_date, total_rent, special_terms } = req.body;
    const tenant_id = req.user.id;

    // Validate required fields
    if (!property_id || !start_date || !end_date || !total_rent) {
      return res.status(400).json({
        status: 'error',
        message: 'Property ID, start date, end date, and total rent are required'
      });
    }

    // Check if property exists and get landlord info
    const propertyQuery = `
      SELECT p.*, u.id as landlord_id, u.email as landlord_email, u.phone as landlord_phone
      FROM properties p 
      JOIN users u ON p.landlord_id = u.id 
      WHERE p.property_id = ? AND p.availability_status = 'available'
    `;
    
    const [properties] = await db.execute(propertyQuery, [property_id]);
    
    if (properties.length === 0) {
      return res.status(404).json({
        status: 'error',
        message: 'Property not found or not available'
      });
    }

    const property = properties[0];

    // Check if tenant already has a pending booking for this property
    const existingBookingQuery = `
      SELECT * FROM bookings 
      WHERE property_id = ? AND tenant_id = ? AND status IN ('pending', 'approved')
    `;
    
    const [existingBookings] = await db.execute(existingBookingQuery, [property_id, tenant_id]);
    
    if (existingBookings.length > 0) {
      return res.status(400).json({
        status: 'error',
        message: 'You already have an active or pending booking for this property'
      });
    }

    // Create booking
    const insertQuery = `
      INSERT INTO bookings (property_id, tenant_id, landlord_id, start_date, end_date, total_rent, special_terms, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')
    `;
    
    const [result] = await db.execute(insertQuery, [
      property_id,
      tenant_id,
      property.landlord_id,
      start_date,
      end_date,
      total_rent,
      special_terms || null
    ]);

    // Update property status to pending
    await db.execute(
      'UPDATE properties SET availability_status = ? WHERE property_id = ?',
      ['pending', property_id]
    );

    // Create notification for landlord
    const notificationMessage = `New booking request for your property: ${property.title}`;
    
    await db.execute(
      'INSERT INTO notifications (user_id, title, message, type, related_id) VALUES (?, ?, ?, ?, ?)',
      [property.landlord_id, 'New Booking Request', notificationMessage, 'booking', result.insertId]
    );

    // Send email notification to landlord (optional)
    try {
      await sendNotification({
        to: property.landlord_email,
        subject: 'New Booking Request - Kwetupay',
        message: `
          Hello Landlord,
          
          You have received a new booking request for your property: ${property.title}
          Requested by: ${req.user.name}
          Proposed rent: KES ${total_rent}
          Start date: ${new Date(start_date).toLocaleDateString()}
          End date: ${new Date(end_date).toLocaleDateString()}
          
          Please log in to your dashboard to review this request.
          
          Best regards,
          Kwetupay Team
        `
      });
    } catch (emailError) {
      console.error('Failed to send email notification:', emailError);
    }

    res.status(201).json({
      status: 'success',
      message: 'Booking request submitted successfully! The landlord has been notified.',
      data: {
        booking: {
          id: result.insertId,
          property_id,
          start_date,
          end_date,
          total_rent,
          status: 'pending'
        }
      }
    });

  } catch (error) {
    console.error('Booking creation error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Internal server error'
    });
  }
};

// Get bookings for tenant
exports.getMyBookings = async (req, res) => {
  try {
    const tenant_id = req.user.id;
    
    const query = `
      SELECT b.*, p.title, p.city, p.neighborhood, p.images, u.name as landlord_name
      FROM bookings b
      JOIN properties p ON b.property_id = p.property_id
      JOIN users u ON b.landlord_id = u.id
      WHERE b.tenant_id = ?
      ORDER BY b.created_at DESC
    `;
    
    const [bookings] = await db.execute(query, [tenant_id]);
    
    res.json({
      status: 'success',
      data: { bookings }
    });
  } catch (error) {
    console.error('Get bookings error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Internal server error'
    });
  }
};

// Get bookings for landlord's properties
exports.getLandlordBookings = async (req, res) => {
  try {
    const landlord_id = req.user.id;
    
    const query = `
      SELECT b.*, p.title, p.city, p.neighborhood, p.images, u.name as tenant_name, u.phone as tenant_phone
      FROM bookings b
      JOIN properties p ON b.property_id = p.property_id
      JOIN users u ON b.tenant_id = u.id
      WHERE b.landlord_id = ?
      ORDER BY b.created_at DESC
    `;
    
    const [bookings] = await db.execute(query, [landlord_id]);
    
    res.json({
      status: 'success',
      data: { bookings }
    });
  } catch (error) {
    console.error('Get landlord bookings error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Internal server error'
    });
  }
};

// Update booking status
exports.updateBookingStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    const user_id = req.user.id;

    // Validate status
    if (!['approved', 'rejected', 'cancelled'].includes(status)) {
      return res.status(400).json({
        status: 'error',
        message: 'Invalid status'
      });
    }

    // Check if booking exists and user has permission
    const bookingQuery = `
      SELECT b.*, p.landlord_id, p.title 
      FROM bookings b 
      JOIN properties p ON b.property_id = p.property_id 
      WHERE b.id = ?
    `;
    
    const [bookings] = await db.execute(bookingQuery, [id]);
    
    if (bookings.length === 0) {
      return res.status(404).json({
        status: 'error',
        message: 'Booking not found'
      });
    }

    const booking = bookings[0];

    // Check permissions (only landlord can approve/reject, only tenant can cancel)
    if (status === 'cancelled' && booking.tenant_id !== user_id) {
      return res.status(403).json({
        status: 'error',
        message: 'Only the tenant can cancel this booking'
      });
    }

    if (['approved', 'rejected'].includes(status) && booking.landlord_id !== user_id) {
      return res.status(403).json({
        status: 'error',
        message: 'Only the landlord can approve or reject bookings'
      });
    }

    // Update booking status
    await db.execute(
      'UPDATE bookings SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      [status, id]
    );

    // Update property availability based on status
    let propertyStatus = 'available';
    if (status === 'approved') {
      propertyStatus = 'occupied';
    } else if (status === 'rejected' || status === 'cancelled') {
      propertyStatus = 'available';
    }

    await db.execute(
      'UPDATE properties SET availability_status = ? WHERE property_id = ?',
      [propertyStatus, booking.property_id]
    );

    // Create notification
    const notificationMessage = `Your booking for "${booking.title}" has been ${status}`;
    const notificationUserId = status === 'cancelled' ? booking.landlord_id : booking.tenant_id;
    
    await db.execute(
      'INSERT INTO notifications (user_id, title, message, type, related_id) VALUES (?, ?, ?, ?, ?)',
      [notificationUserId, 'Booking Status Updated', notificationMessage, 'booking', id]
    );

    res.json({
      status: 'success',
      message: `Booking ${status} successfully`
    });

  } catch (error) {
    console.error('Update booking status error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Internal server error'
    });
  }
};

// Get booking by ID
exports.getBookingById = async (req, res) => {
  try {
    const { id } = req.params;
    const user_id = req.user.id;

    const query = `
      SELECT b.*, p.title, p.city, p.neighborhood, p.images, 
             landlord.name as landlord_name, landlord.phone as landlord_phone,
             tenant.name as tenant_name, tenant.phone as tenant_phone
      FROM bookings b
      JOIN properties p ON b.property_id = p.property_id
      JOIN users landlord ON b.landlord_id = landlord.id
      JOIN users tenant ON b.tenant_id = tenant.id
      WHERE b.id = ? AND (b.tenant_id = ? OR b.landlord_id = ?)
    `;
    
    const [bookings] = await db.execute(query, [id, user_id, user_id]);
    
    if (bookings.length === 0) {
      return res.status(404).json({
        status: 'error',
        message: 'Booking not found'
      });
    }

    res.json({
      status: 'success',
      data: { booking: bookings[0] }
    });
  } catch (error) {
    console.error('Get booking error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Internal server error'
    });
  }
};
// Get landlord's bookings
exports.getLandlordBookings = async (req, res) => {
  try {
    const landlord_id = req.user.id;
    
    const query = `
      SELECT b.*, p.title, p.city, u.name as tenant_name, u.phone as tenant_phone
      FROM bookings b
      JOIN properties p ON b.property_id = p.property_id
      JOIN users u ON b.tenant_id = u.id
      WHERE b.landlord_id = $1
      ORDER BY b.created_at DESC
    `;
    
    const { rows: bookings } = await db.query(query, [landlord_id]);
    
    res.json({
      status: 'success',
      data: { bookings }
    });
  } catch (error) {
    console.error('Get landlord bookings error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Internal server error'
    });
  }
};