const express = require('express');
const {
  updateMe,
  deleteMe,
  getMyBookings,
  getMyReviews,
  createUser,
  getAllUsers,
  getUser,
  updateUser,
  deleteUser,
  getUserStats,
  getMyWishlist,
  toggleWishlist,
} = require('../controllers/userController');
const { protect, restrictTo, requirePermission, staffElevate } = require('../middleware/auth');

const router = express.Router();

// All routes after this middleware are protected
router.use(protect);

// User routes (authenticated users)
router.patch('/update-me', updateMe);
router.delete('/delete-me', deleteMe);
router.get('/my-bookings', getMyBookings);
router.get('/my-reviews', getMyReviews);
router.get('/wishlist', getMyWishlist);
router.post('/wishlist/:tourId', toggleWishlist);

// Admin only routes
router.use(requirePermission('users'));

router.get('/', getAllUsers);
router.post('/', createUser);
router.get('/stats', getUserStats);
router.get('/:id', getUser);
router.patch('/:id', updateUser);
router.delete('/:id', deleteUser);

module.exports = router;