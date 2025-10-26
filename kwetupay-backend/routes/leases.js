const express = require('express');
const { query, getClient } = require('../config/database');
const { authenticateToken, authorizeRoles } = require('../middleware/auth');

const router = express.Router();

// Get tenant's leases (for units)
router.get('/my-leases', authenticateToken, authorizeRoles('tenant'), async (req, res) => {
  try {
    const result = await query(
      `SELECT 
        l.lease_id, l.lease_number, l.start_date, l.end_date, l.monthly_rent,
        l.status, l.created_at, l.updated_at,
        b.booking_id, b.unit_id, b.special_terms,
        u.unit_number, u.unit_type, u.specifications,
        p.title as property_title, p.address, p.city, p.property_type,
        p.bedrooms, p.bathrooms, p.area_sqft,
        ld.first_name as landlord_name, ld.phone_number as landlord_phone,
        ld.email as landlord_email
       FROM leases l
       JOIN bookings b ON l.booking_id = b.booking_id
       JOIN property_units u ON b.unit_id = u.unit_id
       JOIN properties p ON u.property_id = p.property_id
       JOIN users ld ON p.landlord_id = ld.user_id
       WHERE b.tenant_id = $1
       ORDER BY l.created_at DESC`,
      [req.user.user_id]
    );

    // Calculate lease details
    const leases = result.rows.map(lease => {
      const today = new Date();
      const endDate = new Date(lease.end_date);
      const daysRemaining = Math.ceil((endDate - today) / (1000 * 60 * 60 * 24));
      
      // Calculate next payment date (1st of next month)
      const nextPaymentDate = new Date();
      nextPaymentDate.setMonth(nextPaymentDate.getMonth() + 1);
      nextPaymentDate.setDate(1);
      
      return {
        ...lease,
        specifications: lease.specifications || {},
        days_remaining: daysRemaining > 0 ? daysRemaining : 0,
        next_payment_date: nextPaymentDate.toISOString().split('T')[0],
        next_payment_amount: lease.monthly_rent,
        is_active: lease.status === 'active' && daysRemaining > 0
      };
    });

    res.json({
      status: 'success',
      data: {
        leases,
        count: leases.length
      }
    });

  } catch (error) {
    console.error('My leases fetch error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Internal server error'
    });
  }
});

// Get lease by ID with unit details
router.get('/:leaseId', authenticateToken, async (req, res) => {
  try {
    const { leaseId } = req.params;

    const result = await query(
      `SELECT 
        l.lease_id, l.lease_number, l.start_date, l.end_date, l.monthly_rent,
        l.status, l.terms, l.created_at, l.updated_at,
        b.booking_id, b.unit_id, b.special_terms,
        u.unit_number, u.unit_type, u.specifications,
        p.title as property_title, p.address, p.city, p.property_type,
        p.bedrooms, p.bathrooms, p.area_sqft, p.amenities,
        ld.first_name as landlord_name, ld.phone_number as landlord_phone,
        ld.email as landlord_email,
        t.first_name as tenant_name, t.phone_number as tenant_phone,
        t.email as tenant_email
       FROM leases l
       JOIN bookings b ON l.booking_id = b.booking_id
       JOIN property_units u ON b.unit_id = u.unit_id
       JOIN properties p ON u.property_id = p.property_id
       JOIN users ld ON p.landlord_id = ld.user_id
       JOIN users t ON b.tenant_id = t.user_id
       WHERE l.lease_id = $1`,
      [leaseId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        status: 'error',
        message: 'Lease not found'
      });
    }

    const lease = result.rows[0];
    
    // Verify user has access to this lease
    if (req.user.role === 'tenant' && lease.tenant_id !== req.user.user_id) {
      return res.status(403).json({
        status: 'error',
        message: 'Access denied'
      });
    }

    // Calculate lease timeline
    const today = new Date();
    const startDate = new Date(lease.start_date);
    const endDate = new Date(lease.end_date);
    const totalMonths = (endDate.getFullYear() - startDate.getFullYear()) * 12 + (endDate.getMonth() - startDate.getMonth());
    const monthsCompleted = Math.max(0, (today.getFullYear() - startDate.getFullYear()) * 12 + (today.getMonth() - startDate.getMonth()));
    const monthsRemaining = Math.max(0, totalMonths - monthsCompleted);

    const leaseDetails = {
      ...lease,
      specifications: lease.specifications || {},
      amenities: lease.amenities || {},
      total_months: totalMonths,
      months_completed: monthsCompleted,
      months_remaining: monthsRemaining,
      progress_percentage: Math.round((monthsCompleted / totalMonths) * 100),
      is_active: lease.status === 'active' && monthsRemaining > 0
    };

    res.json({
      status: 'success',
      data: {
        lease: leaseDetails
      }
    });

  } catch (error) {
    console.error('Lease fetch error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Internal server error'
    });
  }
});

// Get lease payments
router.get('/:leaseId/payments', authenticateToken, async (req, res) => {
  try {
    const { leaseId } = req.params;

    // Verify lease exists and user has access
    const leaseCheck = await query(
      `SELECT l.lease_id, b.tenant_id, p.landlord_id 
       FROM leases l
       JOIN bookings b ON l.booking_id = b.booking_id
       JOIN properties p ON b.property_id = p.property_id
       WHERE l.lease_id = $1`,
      [leaseId]
    );

    if (leaseCheck.rows.length === 0) {
      return res.status(404).json({
        status: 'error',
        message: 'Lease not found'
      });
    }

    const lease = leaseCheck.rows[0];

    // Check access
    if (req.user.role === 'tenant' && lease.tenant_id !== req.user.user_id) {
      return res.status(403).json({
        status: 'error',
        message: 'Access denied'
      });
    }

    // Get payments for this lease
    const paymentsResult = await query(
      `SELECT 
        p.payment_id, p.amount, p.payment_method, p.status,
        p.payment_date, p.created_at,
        m.mpesa_code, m.phone_number,
        i.invoice_number, i.items
       FROM payments p
       LEFT JOIN mpesa_transactions m ON p.payment_id = m.payment_id
       LEFT JOIN invoices i ON p.payment_id = i.payment_id
       WHERE p.lease_id = $1
       ORDER BY p.created_at DESC`,
      [leaseId]
    );

    res.json({
      status: 'success',
      data: {
        payments: paymentsResult.rows,
        count: paymentsResult.rows.length
      }
    });

  } catch (error) {
    console.error('Lease payments fetch error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Internal server error'
    });
  }
});

module.exports = router;