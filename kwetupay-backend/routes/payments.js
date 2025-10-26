const express = require('express');
const { query, getClient } = require('../config/database');
const { authenticateToken, authorizeRoles } = require('../middleware/auth');
const { emitToUser } = require('../services/socketService');

const router = express.Router();

// Get tenant's payment history
router.get('/my-payments', authenticateToken, authorizeRoles('tenant'), async (req, res) => {
  try {
    const result = await query(
      `SELECT 
        p.payment_id, p.lease_id, p.amount, p.payment_method, p.status,
        p.payment_date, p.created_at,
        l.lease_number,
        pu.unit_number,
        pr.title as property_title,
        m.mpesa_code, m.phone_number
       FROM payments p
       JOIN leases l ON p.lease_id = l.lease_id
       JOIN bookings b ON l.booking_id = b.booking_id
       JOIN property_units pu ON b.unit_id = pu.unit_id
       JOIN properties pr ON b.property_id = pr.property_id
       LEFT JOIN mpesa_transactions m ON p.payment_id = m.payment_id
       WHERE b.tenant_id = $1
       ORDER BY p.created_at DESC`,
      [req.user.user_id]
    );

    res.json({
      status: 'success',
      data: {
        payments: result.rows,
        count: result.rows.length
      }
    });

  } catch (error) {
    console.error('My payments fetch error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Internal server error'
    });
  }
});

// Get landlord's payment history
router.get('/landlord/payments', authenticateToken, authorizeRoles('landlord'), async (req, res) => {
  try {
    const result = await query(
      `SELECT 
        p.payment_id, p.lease_id, p.amount, p.payment_method, p.status,
        p.payment_date, p.created_at,
        l.lease_number,
        pu.unit_number,
        pr.title as property_title,
        u.first_name as tenant_name, u.phone_number as tenant_phone,
        m.mpesa_code, m.phone_number
       FROM payments p
       JOIN leases l ON p.lease_id = l.lease_id
       JOIN bookings b ON l.booking_id = b.booking_id
       JOIN property_units pu ON b.unit_id = pu.unit_id
       JOIN properties pr ON b.property_id = pr.property_id
       JOIN users u ON b.tenant_id = u.user_id
       LEFT JOIN mpesa_transactions m ON p.payment_id = m.payment_id
       WHERE pr.landlord_id = $1
       ORDER BY p.created_at DESC`,
      [req.user.user_id]
    );

    res.json({
      status: 'success',
      data: {
        payments: result.rows,
        count: result.rows.length
      }
    });

  } catch (error) {
    console.error('Landlord payments fetch error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Internal server error'
    });
  }
});

// Initiate M-Pesa payment
router.post('/mpesa', authenticateToken, authorizeRoles('tenant'), async (req, res) => {
  const client = await getClient();
  
  try {
    await client.query('BEGIN');

    const { lease_id, amount, phone_number } = req.body;

    // Validate lease exists and belongs to tenant
    const leaseCheck = await client.query(
      `SELECT l.lease_id, l.monthly_rent, b.tenant_id, b.unit_id, b.property_id,
              pr.landlord_id, pr.title as property_title,
              u.first_name as tenant_name
       FROM leases l
       JOIN bookings b ON l.booking_id = b.booking_id
       JOIN properties pr ON b.property_id = pr.property_id
       JOIN users u ON b.tenant_id = u.user_id
       WHERE l.lease_id = $1 AND b.tenant_id = $2`,
      [lease_id, req.user.user_id]
    );

    if (leaseCheck.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({
        status: 'error',
        message: 'Lease not found or access denied'
      });
    }

    const lease = leaseCheck.rows[0];

    // Validate amount is at least monthly rent
    if (parseFloat(amount) < lease.monthly_rent) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        status: 'error',
        message: `Payment amount must be at least ${lease.monthly_rent}`
      });
    }

    // Create payment record
    const paymentResult = await client.query(
      `INSERT INTO payments (lease_id, amount, payment_method, status)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [lease_id, amount, 'mpesa', 'pending']
    );

    // Create M-Pesa transaction record
    const mpesaResult = await client.query(
      `INSERT INTO mpesa_transactions (payment_id, phone_number, amount, status)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [paymentResult.rows[0].payment_id, phone_number, amount, 'initiated']
    );

    // In a real implementation, you would call M-Pesa API here
    // For demo purposes, we'll simulate the payment
    const mpesaResponse = await simulateMpesaPayment({
      phone_number,
      amount,
      payment_id: paymentResult.rows[0].payment_id
    });

    await client.query('COMMIT');

    res.json({
      status: 'success',
      message: 'M-Pesa payment initiated successfully',
      data: {
        payment: paymentResult.rows[0],
        mpesa_transaction: mpesaResult.rows[0],
        mpesa_response: mpesaResponse
      }
    });

  } catch (error) {
    await client.query('ROLLBACK');
    console.error('M-Pesa payment initiation error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Internal server error during payment initiation'
    });
  } finally {
    client.release();
  }
});

// M-Pesa webhook for payment confirmation
router.post('/mpesa-webhook', async (req, res) => {
  const client = await getClient();
  
  try {
    await client.query('BEGIN');

    const webhookData = req.body;
    
    // Parse M-Pesa callback data (simplified for demo)
    const {
      TransactionType,
      TransID,
      TransTime,
      TransAmount,
      BusinessShortCode,
      BillRefNumber,
      MSISDN,
      FirstName,
      MiddleName,
      LastName
    } = webhookData;

    // In real implementation, you would:
    // 1. Verify the webhook is from M-Pesa
    // 2. Extract payment reference from BillRefNumber
    // 3. Update payment status

    // For demo, we'll simulate successful payment
    if (TransID && parseFloat(TransAmount) > 0) {
      // Find payment by some reference (in real app, use BillRefNumber)
      const paymentResult = await client.query(
        `SELECT p.payment_id, p.lease_id, b.unit_id, b.property_id, pr.landlord_id
         FROM payments p
         JOIN leases l ON p.lease_id = l.lease_id
         JOIN bookings b ON l.booking_id = b.booking_id
         JOIN properties pr ON b.property_id = pr.property_id
         WHERE p.status = 'pending'
         LIMIT 1`
      );

      if (paymentResult.rows.length > 0) {
        const payment = paymentResult.rows[0];

        // Update payment status to completed
        await client.query(
          'UPDATE payments SET status = $1, payment_date = NOW() WHERE payment_id = $2',
          ['completed', payment.payment_id]
        );

        // Update M-Pesa transaction
        await client.query(
          `UPDATE mpesa_transactions 
           SET mpesa_code = $1, status = 'completed', completed_at = NOW()
           WHERE payment_id = $2`,
          [TransID, payment.payment_id]
        );

        // Mark unit as occupied (automatically when payment is completed)
        await client.query(
          'UPDATE property_units SET status = $1, updated_at = NOW() WHERE unit_id = $2',
          ['occupied', payment.unit_id]
        );

        // Notify landlord about successful payment
        emitToUser(payment.landlord_id, 'payment:completed', {
          payment_id: payment.payment_id,
          amount: TransAmount,
          property_id: payment.property_id,
          unit_id: payment.unit_id,
          message: `Tenant has successfully paid KES ${TransAmount}`
        });

        await client.query('COMMIT');

        return res.json({
          ResultCode: 0,
          ResultDesc: "Success"
        });
      }
    }

    await client.query('ROLLBACK');
    
    res.json({
      ResultCode: 1,
      ResultDesc: "Failed"
    });

  } catch (error) {
    await client.query('ROLLBACK');
    console.error('M-Pesa webhook error:', error);
    res.json({
      ResultCode: 1,
      ResultDesc: "Failed"
    });
  } finally {
    client.release();
  }
});

// Simulate M-Pesa payment (for demo purposes)
const simulateMpesaPayment = async (paymentData) => {
  // In real implementation, this would call Safaricom M-Pesa API
  // For demo, we'll simulate the response
  
  return {
    ConversationID: `CONV_${Date.now()}`,
    OriginatorConversationID: `ORG_${Date.now()}`,
    ResponseCode: "0",
    ResponseDescription: "Accept the service request successfully.",
    CustomerMessage: "Success. Request accepted for processing"
  };
};

// Manual payment confirmation (for testing)
router.post('/confirm-payment/:paymentId', authenticateToken, authorizeRoles('landlord'), async (req, res) => {
  const client = await getClient();
  
  try {
    await client.query('BEGIN');

    const { paymentId } = req.params;

    // Verify payment exists and belongs to landlord's property
    const paymentCheck = await client.query(
      `SELECT p.payment_id, p.lease_id, b.unit_id, b.property_id, pr.landlord_id
       FROM payments p
       JOIN leases l ON p.lease_id = l.lease_id
       JOIN bookings b ON l.booking_id = b.booking_id
       JOIN properties pr ON b.property_id = pr.property_id
       WHERE p.payment_id = $1 AND pr.landlord_id = $2`,
      [paymentId, req.user.user_id]
    );

    if (paymentCheck.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({
        status: 'error',
        message: 'Payment not found or access denied'
      });
    }

    const payment = paymentCheck.rows[0];

    // Update payment status
    await client.query(
      'UPDATE payments SET status = $1, payment_date = NOW() WHERE payment_id = $2',
      ['completed', paymentId]
    );

    // Mark unit as occupied
    await client.query(
      'UPDATE property_units SET status = $1, updated_at = NOW() WHERE unit_id = $2',
      ['occupied', payment.unit_id]
    );

    await client.query('COMMIT');

    res.json({
      status: 'success',
      message: 'Payment confirmed and unit marked as occupied',
      data: {
        payment_id: paymentId,
        unit_status: 'occupied'
      }
    });

  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Payment confirmation error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Internal server error'
    });
  } finally {
    client.release();
  }
});

module.exports = router;