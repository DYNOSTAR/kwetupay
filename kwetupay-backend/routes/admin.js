const express = require('express');
const router = express.Router();

// Remove ALL model imports - we'll use mock data only

// Admin Dashboard Stats
router.get('/dashboard/stats', (req, res) => {
  console.log('📊 Admin dashboard stats requested');
  
  res.json({
    status: 'success',
    data: {
      stats: {
        totalProperties: 45,
        totalUsers: 128,
        totalLandlords: 32,
        totalTenants: 96,
        totalBookings: 67,
        pendingBookings: 12,
        activeBookings: 45
      },
      recentActivities: {
        properties: [
          {
            _id: '1',
            title: 'Beautiful Apartment in Westlands',
            landlord: { name: 'John Doe', email: 'john@example.com' },
            createdAt: new Date()
          },
          {
            _id: '2',
            title: 'Modern Studio in Kilimani',
            landlord: { name: 'Sarah Smith', email: 'sarah@example.com' },
            createdAt: new Date(Date.now() - 86400000)
          }
        ],
        bookings: [
          {
            _id: '1',
            property: { title: 'Luxury Villa in Karen' },
            tenant: { name: 'Jane Smith', email: 'jane@example.com' },
            status: 'confirmed',
            createdAt: new Date()
          },
          {
            _id: '2',
            property: { title: 'Apartment in Westlands' },
            tenant: { name: 'Mike Johnson', email: 'mike@example.com' },
            status: 'pending',
            createdAt: new Date(Date.now() - 172800000)
          }
        ]
      }
    }
  });
});

// User Management
router.get('/users', (req, res) => {
  const { page = 1, limit = 10, role, search } = req.query;
  console.log('👥 Admin users list requested:', { page, limit, role, search });
  
  // Mock user data
  const mockUsers = [
    {
      _id: '1',
      name: 'John Landlord',
      email: 'john@example.com',
      role: 'landlord',
      phone: '+254712345678',
      isActive: true,
      createdAt: new Date('2024-01-15')
    },
    {
      _id: '2',
      name: 'Jane Tenant',
      email: 'jane@example.com',
      role: 'tenant',
      phone: '+254723456789',
      isActive: true,
      createdAt: new Date('2024-02-20')
    },
    {
      _id: '3',
      name: 'Admin User',
      email: 'admin@kwetupay.com',
      role: 'admin',
      phone: '+254700000000',
      isActive: true,
      createdAt: new Date('2024-01-01')
    },
    {
      _id: '4',
      name: 'Mike Property Owner',
      email: 'mike@example.com',
      role: 'landlord',
      phone: '+254734567890',
      isActive: true,
      createdAt: new Date('2024-03-10')
    },
    {
      _id: '5',
      name: 'Sarah Renter',
      email: 'sarah@example.com',
      role: 'tenant',
      phone: '+254745678901',
      isActive: true,
      createdAt: new Date('2024-03-15')
    }
  ];
  
  // Filter by role if provided
  let filteredUsers = mockUsers;
  if (role) {
    filteredUsers = mockUsers.filter(user => user.role === role);
  }
  
  // Filter by search if provided
  if (search) {
    filteredUsers = filteredUsers.filter(user => 
      user.name.toLowerCase().includes(search.toLowerCase()) ||
      user.email.toLowerCase().includes(search.toLowerCase())
    );
  }
  
  // Pagination
  const startIndex = (page - 1) * limit;
  const endIndex = page * limit;
  const paginatedUsers = filteredUsers.slice(startIndex, endIndex);
  
  res.json({
    status: 'success',
    data: {
      users: paginatedUsers,
      totalPages: Math.ceil(filteredUsers.length / limit),
      currentPage: parseInt(page),
      total: filteredUsers.length
    }
  });
});

// Property Management
router.get('/properties', (req, res) => {
  const { page = 1, limit = 10, status, search } = req.query;
  console.log('🏠 Admin properties list requested:', { page, limit, status, search });
  
  // Mock property data
  const mockProperties = [
    {
      _id: '1',
      title: 'Luxury Apartment in Kilimani',
      description: 'Beautiful 3-bedroom apartment with modern amenities',
      address: '123 Kilimani Road, Nairobi',
      city: 'Nairobi',
      neighborhood: 'Kilimani',
      rent_amount: 45000,
      currency: 'KES',
      property_type: 'apartment',
      status: 'available',
      landlord: { 
        _id: '1', 
        name: 'John Doe', 
        email: 'john@example.com' 
      },
      bedrooms: 3,
      bathrooms: 2,
      area_sqft: 1200,
      amenities: {
        wifi: true,
        parking: true,
        security: true,
        furnished: true
      },
      images: [
        {
          url: '/images/apartment1.webp',
          public_id: 'img1',
          isPrimary: true
        }
      ],
      createdAt: new Date('2024-01-20'),
      updatedAt: new Date('2024-01-20')
    },
    {
      _id: '2',
      title: 'Modern Studio in Westlands',
      description: 'Cozy studio apartment perfect for singles',
      address: '456 Westlands Drive, Nairobi',
      city: 'Nairobi',
      neighborhood: 'Westlands',
      rent_amount: 25000,
      currency: 'KES',
      property_type: 'studio',
      status: 'occupied',
      landlord: { 
        _id: '2', 
        name: 'Sarah Smith', 
        email: 'sarah@example.com' 
      },
      bedrooms: 1,
      bathrooms: 1,
      area_sqft: 600,
      amenities: {
        wifi: true,
        parking: false,
        security: true,
        furnished: true
      },
      images: [
        {
          url: '/images/apartment2.webp',
          public_id: 'img2',
          isPrimary: true
        }
      ],
      createdAt: new Date('2024-02-15'),
      updatedAt: new Date('2024-03-01')
    },
    {
      _id: '3',
      title: 'Spacious Family House in Karen',
      description: '4-bedroom family house with garden and parking',
      address: '789 Karen Road, Nairobi',
      city: 'Nairobi',
      neighborhood: 'Karen',
      rent_amount: 120000,
      currency: 'KES',
      property_type: 'house',
      status: 'available',
      landlord: { 
        _id: '3', 
        name: 'Mike Johnson', 
        email: 'mike@example.com' 
      },
      bedrooms: 4,
      bathrooms: 3,
      area_sqft: 2200,
      amenities: {
        wifi: true,
        parking: true,
        security: true,
        garden: true,
        furnished: false
      },
      images: [
        {
          url: '/images/apartment3.jpg',
          public_id: 'img3',
          isPrimary: true
        }
      ],
      createdAt: new Date('2024-03-01'),
      updatedAt: new Date('2024-03-01')
    }
  ];
  
  // Filter by status if provided
  let filteredProperties = mockProperties;
  if (status) {
    filteredProperties = mockProperties.filter(property => property.status === status);
  }
  
  // Filter by search if provided
  if (search) {
    filteredProperties = filteredProperties.filter(property => 
      property.title.toLowerCase().includes(search.toLowerCase()) ||
      property.address.toLowerCase().includes(search.toLowerCase()) ||
      property.city.toLowerCase().includes(search.toLowerCase()) ||
      property.neighborhood.toLowerCase().includes(search.toLowerCase())
    );
  }
  
  // Pagination
  const startIndex = (page - 1) * limit;
  const endIndex = page * limit;
  const paginatedProperties = filteredProperties.slice(startIndex, endIndex);
  
  res.json({
    status: 'success',
    data: {
      properties: paginatedProperties,
      totalPages: Math.ceil(filteredProperties.length / limit),
      currentPage: parseInt(page),
      total: filteredProperties.length
    }
  });
});

// Booking Management
router.get('/bookings', (req, res) => {
  const { page = 1, limit = 10, status } = req.query;
  console.log('📅 Admin bookings list requested:', { page, limit, status });
  
  // Mock booking data
  const mockBookings = [
    {
      _id: '1',
      property: { 
        _id: '1',
        title: 'Luxury Apartment in Kilimani',
        address: '123 Kilimani Road, Nairobi',
        rent_amount: 45000
      },
      tenant: { 
        _id: '2',
        name: 'Alice Johnson',
        email: 'alice@example.com',
        phone: '+254734567890'
      },
      landlord: { 
        _id: '1',
        name: 'John Doe',
        email: 'john@example.com'
      },
      moveInDate: new Date('2024-11-01'),
      moveOutDate: new Date('2025-10-31'),
      totalAmount: 540000,
      status: 'confirmed',
      paymentStatus: 'paid',
      createdAt: new Date('2024-09-15'),
      updatedAt: new Date('2024-09-20')
    },
    {
      _id: '2',
      property: { 
        _id: '2',
        title: 'Modern Studio in Westlands',
        address: '456 Westlands Drive, Nairobi',
        rent_amount: 25000
      },
      tenant: { 
        _id: '3',
        name: 'Bob Wilson',
        email: 'bob@example.com',
        phone: '+254745678901'
      },
      landlord: { 
        _id: '2',
        name: 'Sarah Smith',
        email: 'sarah@example.com'
      },
      moveInDate: new Date('2024-12-01'),
      moveOutDate: null,
      totalAmount: 300000,
      status: 'pending',
      paymentStatus: 'pending',
      createdAt: new Date('2024-09-18'),
      updatedAt: new Date('2024-09-18')
    },
    {
      _id: '3',
      property: { 
        _id: '3',
        title: 'Spacious Family House in Karen',
        address: '789 Karen Road, Nairobi',
        rent_amount: 120000
      },
      tenant: { 
        _id: '4',
        name: 'Carol Davis',
        email: 'carol@example.com',
        phone: '+254756789012'
      },
      landlord: { 
        _id: '3',
        name: 'Mike Johnson',
        email: 'mike@example.com'
      },
      moveInDate: new Date('2024-10-15'),
      moveOutDate: new Date('2025-10-14'),
      totalAmount: 1440000,
      status: 'completed',
      paymentStatus: 'paid',
      createdAt: new Date('2024-08-10'),
      updatedAt: new Date('2024-10-15')
    }
  ];
  
  // Filter by status if provided
  let filteredBookings = mockBookings;
  if (status) {
    filteredBookings = mockBookings.filter(booking => booking.status === status);
  }
  
  // Pagination
  const startIndex = (page - 1) * limit;
  const endIndex = page * limit;
  const paginatedBookings = filteredBookings.slice(startIndex, endIndex);
  
  res.json({
    status: 'success',
    data: {
      bookings: paginatedBookings,
      totalPages: Math.ceil(filteredBookings.length / limit),
      currentPage: parseInt(page),
      total: filteredBookings.length
    }
  });
});

// Update booking status
router.patch('/bookings/:id/status', (req, res) => {
  const { status } = req.body;
  const bookingId = req.params.id;
  
  console.log(`🔄 Updating booking ${bookingId} status to: ${status}`);
  
  // Simulate successful update
  res.json({
    status: 'success',
    data: {
      booking: {
        _id: bookingId,
        status: status,
        updatedAt: new Date()
      }
    },
    message: `Booking status updated to ${status} successfully`
  });
});

// Update property status
router.patch('/properties/:id/status', (req, res) => {
  const { status } = req.body;
  const propertyId = req.params.id;
  
  console.log(`🔄 Updating property ${propertyId} status to: ${status}`);
  
  // Simulate successful update
  res.json({
    status: 'success',
    data: {
      property: {
        _id: propertyId,
        status: status,
        updatedAt: new Date()
      }
    },
    message: `Property status updated to ${status} successfully`
  });
});

// Delete property
router.delete('/properties/:id', (req, res) => {
  const propertyId = req.params.id;
  
  console.log(`🗑️ Deleting property: ${propertyId}`);
  
  // Simulate successful deletion
  res.json({
    status: 'success',
    message: `Property deleted successfully`,
    deletedId: propertyId
  });
});

// Health check for admin routes
router.get('/health', (req, res) => {
  res.json({
    status: 'success',
    message: 'Admin routes are working',
    timestamp: new Date().toISOString()
  });
});

module.exports = router;