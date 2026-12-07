const User = require('../models/User');
const APIFeatures = require('../utils/apiFeatures');
const catchAsync = require('../utils/catchAsync');
const AppError = require('../utils/AppError');

const filterObj = (obj, ...allowedFields) => {
  const newObj = {};
  Object.keys(obj).forEach((el) => {
    if (allowedFields.includes(el)) newObj[el] = obj[el];
  });
  return newObj;
};

const updateMe = catchAsync(async (req, res, next) => {
  // Create error if user POSTs password data
  if (req.body.password || req.body.passwordConfirm) {
    return next(
      new AppError(
        'This route is not for password updates. Please use /update-password.',
        400
      )
    );
  }

  // Filter out unwanted field names that are not allowed to be updated
  const filteredBody = filterObj(
    req.body,
    'name',
    'email',
    'phone',
    'dateOfBirth',
    'nationality',
    'preferences',
    'avatar'
  );

  // Update user document
  const updatedUser = await User.findByIdAndUpdate(req.user.id, filteredBody, {
    new: true,
    runValidators: true,
  });

  res.status(200).json({
    status: 'success',
    data: {
      user: updatedUser,
    },
  });
});

const deleteMe = catchAsync(async (req, res, next) => {
  await User.findByIdAndUpdate(req.user.id, { isActive: false });

  res.status(204).json({
    status: 'success',
    data: null,
  });
});

const getMyBookings = catchAsync(async (req, res, next) => {
  const Booking = require('../models/Booking');

  const features = new APIFeatures(
    Booking.find({ user: req.user.id }),
    req.query
  )
    .filter()
    .sort()
    .limitFields()
    .paginate();

  const bookings = await features.query
    .populate({
      path: "tour",
      select: "name slug images price duration location plantingLocation treesPlanted",
      populate: {
        path: "plantingLocation",
        select: "locationName plantSpecies country",
        populate: {
          path: "country",
          select: "name",
        },
      },
    })
    .populate("user", "name email");

  const total = await Booking.countDocuments({ user: req.user.id });

  res.status(200).json({
    status: 'success',
    results: bookings.length,
    total,
    data: {
      bookings,
    },
  });
});

const getMyReviews = catchAsync(async (req, res, next) => {
  const Review = require('../models/Review');

  const features = new APIFeatures(
    Review.find({ user: req.user.id }),
    req.query
  )
    .filter()
    .sort()
    .limitFields()
    .paginate();

  const reviews = await features.query
    .populate('tour', 'name slug images')
    .populate('booking', 'bookingReference startDate');

  const total = await Review.countDocuments({ user: req.user.id });

  res.status(200).json({
    status: 'success',
    results: reviews.length,
    total,
    data: {
      reviews,
    },
  });
});

const getMyWishlist = catchAsync(async (req, res, next) => {
  const user = await User.findById(req.user.id).populate({
    path: 'wishlist',
    select: 'name slug images price duration location ratingsAverage ratingsQuantity startDates country',
  });

  if (!user) {
    return next(new AppError('User not found', 404));
  }

  res.status(200).json({
    status: 'success',
    results: user.wishlist.length,
    data: {
      wishlist: user.wishlist,
    },
  });
});

const toggleWishlist = catchAsync(async (req, res, next) => {
  const { tourId } = req.params;
  const user = await User.findById(req.user.id);

  if (!user) {
    return next(new AppError('User not found', 404));
  }

  // check if tour is already in wishlist
  const index = user.wishlist.indexOf(tourId);

  let message = '';
  if (index === -1) {
    // add to wishlist
    user.wishlist.push(tourId);
    message = 'Tour added to wishlist';
  } else {
    // remove from wishlist
    user.wishlist.splice(index, 1);
    message = 'Tour removed from wishlist';
  }

  await user.save({ validateBeforeSave: false });

  res.status(200).json({
    status: 'success',
    message,
    data: {
      wishlist: user.wishlist,
    },
  });
});

// Admin only functions
const getAllUsers = catchAsync(async (req, res, next) => {
  const features = new APIFeatures(User.find().populate({ path: 'adminRole', select: 'name color' }), req.query)
    .filter()
    .sort()
    .limitFields()
    .paginate();

  const users = await features.query;
  const total = await User.countDocuments();

  res.status(200).json({
    status: 'success',
    results: users.length,
    total,
    data: {
      users,
    },
  });
});

const getUser = catchAsync(async (req, res, next) => {
  const user = await User.findById(req.params.id);

  if (!user) {
    return next(new AppError('No user found with that ID', 404));
  }

  res.status(200).json({
    status: 'success',
    data: {
      user,
    },
  });
});

const updateUser = catchAsync(async (req, res, next) => {
  // Custom admin roles are only changed through /roles/assign (super admin). Delegated staff (users:manage)
  // must not be able to promote anyone to admin or hand out access.
  delete req.body.adminRole;
  if (!req.access?.isSuper && req.body.role === 'admin') {
    return next(new AppError('Only a super admin can grant the admin role', 403));
  }
  const user = await User.findByIdAndUpdate(req.params.id, req.body, {
    new: true,
    runValidators: true,
  });

  if (!user) {
    return next(new AppError('No user found with that ID', 404));
  }

  res.status(200).json({
    status: 'success',
    data: {
      user,
    },
  });
});

// Admin: create an account directly (pre-verified, no sign-up email needed)
const createUser = catchAsync(async (req, res, next) => {
  const { name, email, password, phone, role = 'user' } = req.body;
  if (!name || !email || !password) {
    return next(new AppError('Name, email and password are required', 400));
  }
  if (String(password).length < 8) {
    return next(new AppError('Password must be at least 8 characters', 400));
  }
  const allowed = ['user', 'partner', 'copywriter', 'affiliate', 'adventure_leader', 'guide', 'leader', 'admin'];
  if (!allowed.includes(role)) return next(new AppError('Invalid role', 400));
  if (role === 'admin' && !req.access?.isSuper) {
    return next(new AppError('Only a super admin can create an admin', 403));
  }
  if (await User.findOne({ email: String(email).toLowerCase().trim() })) {
    return next(new AppError('A user with this email already exists', 409));
  }
  const user = await User.create({
    name,
    email,
    password,
    passwordConfirm: password,
    phone: phone || undefined,
    role,
    isEmailVerified: true,
  });
  user.password = undefined;
  res.status(201).json({ status: 'success', data: { user } });
});

const deleteUser = catchAsync(async (req, res, next) => {
  const user = await User.findByIdAndUpdate(
    req.params.id,
    { isActive: false },
    { new: true }
  );

  if (!user) {
    return next(new AppError('No user found with that ID', 404));
  }

  res.status(204).json({
    status: 'success',
    data: null,
  });
});

const getUserStats = catchAsync(async (req, res, next) => {
  const stats = await User.aggregate([
    {
      $group: {
        _id: '$role',
        count: { $sum: 1 },
      },
    },
  ]);

  const totalUsers = await User.countDocuments({ isActive: true });
  const totalBookings = await require('../models/Booking').countDocuments();
  const totalReviews = await require('../models/Review').countDocuments();

  res.status(200).json({
    status: 'success',
    data: {
      usersByRole: stats,
      totalUsers,
      totalBookings,
      totalReviews,
    },
  });
});

module.exports = {
  createUser,
  updateMe,
  deleteMe,
  getMyBookings,
  getMyReviews,
  getAllUsers,
  getUser,
  updateUser,
  deleteUser,
  getUserStats,
  getMyWishlist,
  toggleWishlist,
};