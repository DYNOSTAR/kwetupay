const express = require('express');
const { query, getClient } = require('../config/database');
const { authenticateToken } = require('../middleware/auth');
const { emitToUser } = require('../services/socketService');

const router = express.Router();

// Create maintenance request (Tenants only)
router.post('/', authenticateToken, async (req, res) => {
  const client = await getClient();
  
  try {
    await client.query('BEGIN');

    const { unit_id, issue_type, title, description, urgency, preferred_date } = req.body;

    // Verify tenant has access to this unit
    const unitCheck = await client.query(
      `SELECT u.unit_id, u.property_id, p.landlord_id, p.title as property_title,
              u.unit_number, b.tenant_id
       FROM property_units u
       JOIN properties p ON u.property_id = p.property_id
       JOIN bookings b ON u.unit_id = b.unit_id
       WHERE u.unit_id = $1 AND b.tenant_id = $2 AND b.booking_status = 'approved'`,
      [unit_id, req.user.user_id]
    );

    if (unitCheck.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(403).json({
        status: 'error',
        message: 'Unit not found or access denied'
      });
    }

    const unit = unitCheck.rows[0];

    // Create maintenance request
    const requestResult = await client.query(
      `INSERT INTO maintenance_requests (
        unit_id, property_id, tenant_id, landlord_id, issue_type, title, 
        description, urgency, preferred_date, status
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      RETURNING *`,
      [
        unit_id,
        unit.property_id,
        req.user.user_id,
        unit.landlord_id,
        issue_type,
        title,
        description,
        urgency || 'medium',
        preferred_date,
        'pending'
      ]
    );

    await client.query('COMMIT');

    const maintenanceRequest = requestResult.rows[0];

    // Notify landlord in real-time
    emitToUser(unit.landlord_id, 'maintenance:new', {
      request: {
        ...maintenanceRequest,
        tenant_name: `${req.user.first_name} ${req.user.last_name}`,
        property_title: unit.property_title,
        unit_number: unit.unit_number
      }
    });

    res.status(201).json({
      status: 'success',
      message: 'Maintenance request submitted successfully',
      data: {
        request: maintenanceRequest
      }
    });

  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Maintenance request creation error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Internal server error'
    });
  } finally {
    client.release();
  }
});

// Get tenant's maintenance requests
router.get('/my-requests', authenticateToken, async (req, res) => {
  try {
    const result = await query(
      `SELECT 
        mr.request_id, mr.issue_type, mr.title, mr.description, mr.urgency,
        mr.preferred_date, mr.status, mr.created_at, mr.updated_at,
        mr.landlord_notes, mr.resolution_date,
        u.unit_number,
        p.title as property_title, p.address, p.city,
        ld.first_name as landlord_name, ld.phone_number as landlord_phone
       FROM maintenance_requests mr
       JOIN property_units u ON mr.unit_id = u.unit_id
       JOIN properties p ON mr.property_id = p.property_id
       JOIN users ld ON mr.landlord_id = ld.user_id
       WHERE mr.tenant_id = $1
       ORDER BY mr.created_at DESC`,
      [req.user.user_id]
    );

    res.json({
      status: 'success',
      data: {
        requests: result.rows,
        count: result.rows.length
      }
    });

  } catch (error) {
    console.error('My maintenance requests fetch error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Internal server error'
    });
  }
});

// Get landlord's maintenance requests
router.get('/landlord/requests', authenticateToken, async (req, res) => {
  try {
    const result = await query(
      `SELECT 
        mr.request_id, mr.issue_type, mr.title, mr.description, mr.urgency,
        mr.preferred_date, mr.status, mr.created_at, mr.updated_at,
        mr.landlord_notes, mr.resolution_date,
        u.unit_number,
        p.title as property_title, p.address, p.city,
        t.first_name as tenant_name, t.last_name as tenant_last_name, 
        t.phone_number as tenant_phone, t.email as tenant_email
       FROM maintenance_requests mr
       JOIN property_units u ON mr.unit_id = u.unit_id
       JOIN properties p ON mr.property_id = p.property_id
       JOIN users t ON mr.tenant_id = t.user_id
       WHERE mr.landlord_id = $1
       ORDER BY 
         CASE mr.urgency 
           WHEN 'high' THEN 1
           WHEN 'medium' THEN 2
           WHEN 'low' THEN 3
           ELSE 4
         END,
         mr.created_at DESC`,
      [req.user.user_id]
    );

    res.json({
      status: 'success',
      data: {
        requests: result.rows,
        count: result.rows.length
      }
    });

  } catch (error) {
    console.error('Landlord maintenance requests fetch error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Internal server error'
    });
  }
});

// Update maintenance request status (Landlords only)
router.put('/:requestId/status', authenticateToken, async (req, res) => {
  const client = await getClient();
  
  try {
    await client.query('BEGIN');

    const { requestId } = req.params;
    const { status, landlord_notes } = req.body;

    const validStatuses = ['pending', 'in_progress', 'completed', 'cancelled'];
    if (!validStatuses.includes(status)) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        status: 'error',
        message: 'Invalid status. Must be: pending, in_progress, completed, or cancelled'
      });
    }

    // Verify request belongs to landlord
    const requestCheck = await client.query(
      'SELECT request_id, tenant_id FROM maintenance_requests WHERE request_id = $1 AND landlord_id = $2',
      [requestId, req.user.user_id]
    );

    if (requestCheck.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({
        status: 'error',
        message: 'Maintenance request not found or access denied'
      });
    }

    const updateData = {
      status,
      updated_at: new Date()
    };

    if (landlord_notes) {
      updateData.landlord_notes = landlord_notes;
    }

    if (status === 'completed') {
      updateData.resolution_date = new Date();
    }

    const result = await client.query(
      `UPDATE maintenance_requests 
       SET status = $1, landlord_notes = $2, resolution_date = $3, updated_at = $4
       WHERE request_id = $5
       RETURNING *`,
      [updateData.status, updateData.landlord_notes, updateData.resolution_date, updateData.updated_at, requestId]
    );

    await client.query('COMMIT');

    // Notify tenant about status update
    const request = result.rows[0];
    emitToUser(request.tenant_id, 'maintenance:updated', {
      request_id: request.request_id,
      status: request.status,
      landlord_notes: request.landlord_notes
    });

    res.json({
      status: 'success',
      message: `Maintenance request ${status} successfully`,
      data: {
        request: result.rows[0]
      }
    });

  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Maintenance status update error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Internal server error'
    });
  } finally {
    client.release();
  }
});

// Get maintenance request by ID
router.get('/:requestId', authenticateToken, async (req, res) => {
  try {
    const { requestId } = req.params;

    const result = await query(
      `SELECT 
        mr.*,
        u.unit_number,
        p.title as property_title, p.address, p.city,
        t.first_name as tenant_name, t.last_name as tenant_last_name, 
        t.phone_number as tenant_phone, t.email as tenant_email,
        ld.first_name as landlord_name, ld.phone_number as landlord_phone
       FROM maintenance_requests mr
       JOIN property_units u ON mr.unit_id = u.unit_id
       JOIN properties p ON mr.property_id = p.property_id
       JOIN users t ON mr.tenant_id = t.user_id
       JOIN users ld ON mr.landlord_id = ld.user_id
       WHERE mr.request_id = $1 AND (mr.tenant_id = $2 OR mr.landlord_id = $2)`,
      [requestId, req.user.user_id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        status: 'error',
        message: 'Maintenance request not found'
      });
    }

    res.json({
      status: 'success',
      data: {
        request: result.rows[0]
      }
    });

  } catch (error) {
    console.error('Maintenance request fetch error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Internal server error'
    });
  }
});

module.exports = router;