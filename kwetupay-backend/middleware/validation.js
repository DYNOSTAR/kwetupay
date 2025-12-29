const validateUserRegistration = (req, res, next) => {
  const { first_name, last_name, email, phone_number, password, role } = req.body;

  if (!first_name || !last_name || !email || !phone_number || !password || !role) {
    return res.status(400).json({
      status: 'error',
      message: 'All fields are required'
    });
  }

  if (!['landlord', 'tenant'].includes(role)) {
    return res.status(400).json({
      status: 'error',
      message: 'Role must be either "landlord" or "tenant"'
    });
  }

  if (password.length < 6) {
    return res.status(400).json({
      status: 'error',
      message: 'Password must be at least 6 characters long'
    });
  }

  next();
};

const validatePropertyCreation = (req, res, next) => {
<<<<<<< HEAD
  const { title, property_type, rent_amount, address, city } = req.body;
=======
  const { title, description, property_type, rent_amount, address, city } = req.body;
>>>>>>> 7da3850ae4b6eb9cf0a8e7b68f018ba345946c1d

  if (!title || !property_type || !rent_amount || !address || !city) {
    return res.status(400).json({
      status: 'error',
      message: 'Title, property type, rent amount, address, and city are required'
    });
  }

<<<<<<< HEAD
  if (Number(rent_amount) <= 0) {
=======
  if (rent_amount <= 0) {
>>>>>>> 7da3850ae4b6eb9cf0a8e7b68f018ba345946c1d
    return res.status(400).json({
      status: 'error',
      message: 'Rent amount must be positive'
    });
  }

  next();
};

<<<<<<< HEAD
=======
module.exports = {
  validateUserRegistration,
  validatePropertyCreation
};
// Add this validation function
>>>>>>> 7da3850ae4b6eb9cf0a8e7b68f018ba345946c1d
const validateBookingCreation = (req, res, next) => {
  const { property_id, start_date, end_date } = req.body;

  if (!property_id || !start_date || !end_date) {
    return res.status(400).json({
      status: 'error',
      message: 'Property ID, start date, and end date are required'
    });
  }

  const startDate = new Date(start_date);
  const endDate = new Date(end_date);
  
<<<<<<< HEAD
  if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) {
    return res.status(400).json({
      status: 'error',
      message: 'Invalid date format'
    });
  }

=======
>>>>>>> 7da3850ae4b6eb9cf0a8e7b68f018ba345946c1d
  if (startDate >= endDate) {
    return res.status(400).json({
      status: 'error',
      message: 'End date must be after start date'
    });
  }

  if (startDate < new Date()) {
    return res.status(400).json({
      status: 'error',
      message: 'Start date cannot be in the past'
    });
  }

  next();
};

<<<<<<< HEAD
=======
// Export the new validation
>>>>>>> 7da3850ae4b6eb9cf0a8e7b68f018ba345946c1d
module.exports = {
  validateUserRegistration,
  validatePropertyCreation,
  validateBookingCreation
};