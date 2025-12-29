const jwt = require('jsonwebtoken');
const { query } = require('../config/database');

<<<<<<< HEAD
/**
 * Authentication middleware - verifies JWT token
 */
const authenticateToken = async (req, res, next) => {
  try {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1]; // Bearer TOKEN

    if (!token) {
      return res.status(401).json({
        status: 'error',
        message: 'Access token required'
      });
    }

    // Verify JWT token
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    
    // Fetch user from database - USING CORRECT COLUMN NAMES FROM YOUR SCHEMA
    const userResult = await query(
      `SELECT 
        user_id, email, first_name, last_name, 
        phone_number, role, is_verified,
        profile_image_url, landlord_id
       FROM users 
       WHERE user_id = $1`,
=======
const authenticateToken = async (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1]; // Bearer TOKEN

  if (!token) {
    return res.status(401).json({
      status: 'error',
      message: 'Access token required'
    });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    
    // Get user from database
    const userResult = await query(
      'SELECT user_id, email, first_name, last_name, role, phone_number FROM users WHERE user_id = $1',
>>>>>>> 7da3850ae4b6eb9cf0a8e7b68f018ba345946c1d
      [decoded.userId]
    );

    if (userResult.rows.length === 0) {
      return res.status(401).json({
        status: 'error',
        message: 'User not found'
      });
    }

<<<<<<< HEAD
    // Attach user to request object
    req.user = userResult.rows[0];
    next();

  } catch (error) {
    console.error('Authentication error:', error);
    
    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({
        status: 'error',
        message: 'Invalid token'
      });
    }
    
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({
        status: 'error',
        message: 'Token expired'
      });
    }

    res.status(500).json({
      status: 'error',
      message: 'Authentication failed'
=======
    req.user = userResult.rows[0];
    next();
  } catch (error) {
    return res.status(403).json({
      status: 'error',
      message: 'Invalid or expired token'
>>>>>>> 7da3850ae4b6eb9cf0a8e7b68f018ba345946c1d
    });
  }
};

<<<<<<< HEAD
/**
 * Authorization middleware - checks user roles
 */
const authorizeRoles = (allowedRoles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        status: 'error',
        message: 'Authentication required'
      });
    }

    // Ensure allowedRoles is always an array
    const rolesArray = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles];
    
    if (!rolesArray.includes(req.user.role)) {
      return res.status(403).json({
        status: 'error',
        message: `Access denied. Required roles: ${rolesArray.join(', ')}`
      });
    }

=======
const authorizeRoles = (...roles) => {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        status: 'error',
        message: 'Insufficient permissions'
      });
    }
>>>>>>> 7da3850ae4b6eb9cf0a8e7b68f018ba345946c1d
    next();
  };
};

<<<<<<< HEAD
/**
 * Simple auth middleware (alias for authenticateToken)
 */
const auth = authenticateToken;

/**
 * Admin-only middleware
 */
const requireAdmin = authorizeRoles(['admin', 'super_admin']);

/**
 * Landlord-only middleware  
 */
const requireLandlord = authorizeRoles(['landlord', 'admin', 'super_admin']);

/**
 * Tenant-only middleware
 */
const requireTenant = authorizeRoles(['tenant', 'admin', 'super_admin']);

module.exports = {
  authenticateToken,
  authorizeRoles,
  auth,
  requireAdmin,
  requireLandlord,
  requireTenant
=======
module.exports = {
  authenticateToken,
  authorizeRoles
>>>>>>> 7da3850ae4b6eb9cf0a8e7b68f018ba345946c1d
};