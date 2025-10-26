const express = require('express');
const { query, getClient } = require('../config/database');
const { authenticateToken } = require('../middleware/auth');
const { emitToUser, getOnlineUsers } = require('../services/socketService');

const router = express.Router();

// Get user's conversations
router.get('/conversations', authenticateToken, async (req, res) => {
  try {
    const result = await query(
      `SELECT 
        DISTINCT ON (CASE WHEN m.sender_id = $1 THEN m.recipient_id ELSE m.sender_id END)
        CASE WHEN m.sender_id = $1 THEN m.recipient_id ELSE m.sender_id END as other_user_id,
        u.first_name, u.last_name, u.role, u.profile_image_url,
        m.content as last_message_content,
        m.created_at as last_message_at,
        m.is_read,
        COUNT(CASE WHEN m.recipient_id = $1 AND m.is_read = false THEN 1 END) as unread_count,
        p.property_id, p.title as property_title
       FROM messages m
       JOIN users u ON (u.user_id = CASE WHEN m.sender_id = $1 THEN m.recipient_id ELSE m.sender_id END)
       LEFT JOIN properties p ON (m.property_id = p.property_id)
       WHERE m.sender_id = $1 OR m.recipient_id = $1
       GROUP BY 
         other_user_id, u.first_name, u.last_name, u.role, u.profile_image_url,
         m.content, m.created_at, m.is_read, p.property_id, p.title
       ORDER BY other_user_id, m.created_at DESC`,
      [req.user.user_id]
    );

    const conversations = result.rows.map(conv => ({
      other_user_id: conv.other_user_id,
      first_name: conv.first_name,
      last_name: conv.last_name,
      role: conv.role,
      profile_image_url: conv.profile_image_url,
      last_message_content: conv.last_message_content,
      last_message_at: conv.last_message_at,
      unread_count: parseInt(conv.unread_count) || 0,
      property_title: conv.property_title,
      is_online: getOnlineUsers().has(conv.other_user_id.toString())
    }));

    res.json({
      status: 'success',
      data: {
        conversations,
        count: conversations.length
      }
    });

  } catch (error) {
    console.error('Conversations fetch error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Internal server error'
    });
  }
});

// Get messages with specific user
router.get('/with/:userId', authenticateToken, async (req, res) => {
  try {
    const { userId } = req.params;

    // Mark messages as read when fetching conversation
    await query(
      'UPDATE messages SET is_read = true, read_at = NOW() WHERE recipient_id = $1 AND sender_id = $2 AND is_read = false',
      [req.user.user_id, userId]
    );

    const result = await query(
      `SELECT 
        m.message_id, m.sender_id, m.recipient_id, m.content, 
        m.property_id, m.is_read, m.read_at, m.created_at,
        p.title as property_title
       FROM messages m
       LEFT JOIN properties p ON m.property_id = p.property_id
       WHERE (m.sender_id = $1 AND m.recipient_id = $2) 
          OR (m.sender_id = $2 AND m.recipient_id = $1)
       ORDER BY m.created_at ASC`,
      [req.user.user_id, userId]
    );

    // Emit read receipt to the other user
    emitToUser(userId, 'messages:read', {
      reader_id: req.user.user_id,
      conversation_id: req.user.user_id
    });

    res.json({
      status: 'success',
      data: {
        messages: result.rows,
        count: result.rows.length
      }
    });

  } catch (error) {
    console.error('Messages fetch error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Internal server error'
    });
  }
});

// Send message
router.post('/', authenticateToken, async (req, res) => {
  const client = await getClient();
  
  try {
    await client.query('BEGIN');

    const { recipient_id, property_id, content } = req.body;

    if (!recipient_id || !content) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        status: 'error',
        message: 'Recipient ID and content are required'
      });
    }

    // Verify recipient exists
    const recipientCheck = await client.query(
      'SELECT user_id FROM users WHERE user_id = $1',
      [recipient_id]
    );

    if (recipientCheck.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({
        status: 'error',
        message: 'Recipient not found'
      });
    }

    // Verify property exists if provided
    if (property_id) {
      const propertyCheck = await client.query(
        'SELECT property_id FROM properties WHERE property_id = $1',
        [property_id]
      );

      if (propertyCheck.rows.length === 0) {
        await client.query('ROLLBACK');
        return res.status(404).json({
          status: 'error',
          message: 'Property not found'
        });
      }
    }

    // Insert message
    const messageResult = await client.query(
      `INSERT INTO messages (sender_id, recipient_id, property_id, content, is_read)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [req.user.user_id, recipient_id, property_id, content, false]
    );

    await client.query('COMMIT');

    const message = messageResult.rows[0];

    // Emit real-time message to recipient
    emitToUser(recipient_id, 'message:new', {
      message: {
        ...message,
        sender_name: req.user.first_name + ' ' + req.user.last_name,
        sender_role: req.user.role
      }
    });

    // Also emit to sender for immediate UI update
    emitToUser(req.user.user_id, 'message:sent', {
      message: {
        ...message,
        sender_name: req.user.first_name + ' ' + req.user.last_name,
        sender_role: req.user.role
      }
    });

    res.json({
      status: 'success',
      message: 'Message sent successfully',
      data: {
        message
      }
    });

  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Message send error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Internal server error'
    });
  } finally {
    client.release();
  }
});

// Mark messages as read
router.put('/read', authenticateToken, async (req, res) => {
  try {
    const { sender_id } = req.body;

    const result = await query(
      'UPDATE messages SET is_read = true, read_at = NOW() WHERE recipient_id = $1 AND sender_id = $2 AND is_read = false RETURNING message_id',
      [req.user.user_id, sender_id]
    );

    // Emit read receipt to sender
    if (result.rows.length > 0) {
      emitToUser(sender_id, 'messages:read', {
        reader_id: req.user.user_id,
        message_ids: result.rows.map(row => row.message_id)
      });
    }

    res.json({
      status: 'success',
      message: 'Messages marked as read',
      data: {
        read_count: result.rows.length
      }
    });

  } catch (error) {
    console.error('Mark read error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Internal server error'
    });
  }
});

// Get unread messages count
router.get('/unread-count', authenticateToken, async (req, res) => {
  try {
    const result = await query(
      'SELECT COUNT(*) as unread_count FROM messages WHERE recipient_id = $1 AND is_read = false',
      [req.user.user_id]
    );

    res.json({
      status: 'success',
      data: {
        unread_count: parseInt(result.rows[0].unread_count) || 0
      }
    });

  } catch (error) {
    console.error('Unread count error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Internal server error'
    });
  }
});

// Get online status of users
router.get('/online-status/:userId', authenticateToken, async (req, res) => {
  try {
    const { userId } = req.params;
    const isOnline = getOnlineUsers().has(userId.toString());

    res.json({
      status: 'success',
      data: {
        user_id: userId,
        is_online: isOnline,
        last_seen: isOnline ? 'now' : null
      }
    });

  } catch (error) {
    console.error('Online status error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Internal server error'
    });
  }
});

module.exports = router;