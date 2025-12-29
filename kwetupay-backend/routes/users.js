const express = require('express');
const router = express.Router();

// Simple test route - NO AUTH, NO CONTROLLER
router.get('/test', (req, res) => {
  res.json({
    status: 'success',
    message: 'Users route is working!'
  });
});

// Simple profile route - NO AUTH for now
router.get('/profile', (req, res) => {
  res.json({
    status: 'success',
    message: 'Profile endpoint - add auth later',
    data: {
      user: {
        id: 1,
        name: 'Test User',
        email: 'test@example.com'
      }
    }
  });
});

module.exports = router;