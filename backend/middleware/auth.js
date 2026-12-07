const jwt = require('jsonwebtoken');
const { promisify } = require('util');
const User = require('../models/User');
const catchAsync = require('../utils/catchAsync');
const AppError = require('../utils/AppError');
const rbac = require('../services/rbac');

const signToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN,
  });
};

const createSendToken = (user, statusCode, res) => {
  const token = signToken(user._id);
  const cookieOptions = {
    expires: new Date(
      Date.now() + process.env.JWT_COOKIE_EXPIRES_IN * 24 * 60 * 60 * 1000
    ),
    httpOnly: true,
  };

  if (process.env.NODE_ENV === 'production') cookieOptions.secure = true;

  res.cookie('jwt', token, cookieOptions);

  // Remove password from output
  user.password = undefined;

  res.status(statusCode).json({
    status: 'success',
    token,
    data: {
      user,
    },
  });
};

const protect = catchAsync(async (req, res, next) => {
  // 1) Getting token and check if it exists
  let token;
  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith('Bearer')
  ) {
    token = req.headers.authorization.split(' ')[1];
  } else if (req.cookies.jwt) {
    token = req.cookies.jwt;
  }

  if (!token) {
    return next(
      new AppError('You are not logged in! Please log in to get access.', 401)
    );
  }

  // 2) Verification token
  const decoded = await promisify(jwt.verify)(token, process.env.JWT_SECRET);

  // 3) Check if user still exists
  const currentUser = await User.findById(decoded.id);
  if (!currentUser) {
    return next(
      new AppError('The user belonging to this token does no longer exist.', 401)
    );
  }

  // 4) Check if user changed password after the token was issued
  if (currentUser.changedPasswordAfter(decoded.iat)) {
    return next(
      new AppError('User recently changed password! Please log in again.', 401)
    );
  }

  // 5) Resolve admin-panel access (custom roles). A user holding a custom role is *restricted*:
  //    their legacy `role` is downgraded in memory (never persisted) so that old `role === 'admin'`
  //    checks deny by default; requirePermission()/staffElevate() lift it only for permitted modules.
  if (currentUser.adminRole) {
    const staffRole = await rbac.getRole(currentUser.adminRole);
    req.access = rbac.buildAccess(currentUser, staffRole);
    if (currentUser.role === 'admin') {
      currentUser.$locals.originalRole = 'admin';
      currentUser.role = 'user';
      currentUser.unmarkModified('role');
    }
  } else {
    req.access = rbac.buildAccess(currentUser, null);
  }

  // Grant access to protected route
  req.user = currentUser;
  next();
});

const restrictTo = (...roles) => {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return next(
        new AppError('You do not have permission to perform this action', 403)
      );
    }
    next();
  };
};

const READ_METHODS = ['GET', 'HEAD', 'OPTIONS'];

// In-memory only: lets legacy controllers (which test req.user.role === 'admin') treat a permitted
// staff member as admin for this request. role is un-marked so it can never be written back.
const elevate = (req) => {
  if (req.user.role !== 'admin') {
    req.user.role = 'admin';
    req.user.unmarkModified('role');
  }
};

/**
 * Gate a route by admin-panel permission. `modules` is a key or an array (any-of).
 * Action defaults to the HTTP method: GET/HEAD → "view", anything else → "manage".
 */
const requirePermission = (modules, opts = {}) => (req, res, next) => {
  if (!req.access) return next(new AppError('You are not logged in! Please log in to get access.', 401));
  const action = opts.action || (READ_METHODS.includes(req.method) ? 'view' : 'manage');
  if (!req.access.hasAny(modules, action)) {
    return next(new AppError('You do not have permission to perform this action', 403));
  }
  elevate(req);
  next();
};

/** Like requirePermission but never rejects: staff with permission get admin powers, everyone else is untouched. */
const staffElevate = (modules, opts = {}) => (req, res, next) => {
  if (req.access && req.access.staff) {
    const action = opts.action || (READ_METHODS.includes(req.method) ? 'view' : 'manage');
    if (req.access.hasAny(modules, action)) elevate(req);
  }
  next();
};

/** Only unrestricted admins (no custom role) — used for role/permission management. */
const superAdminOnly = (req, res, next) => {
  if (!req.access || !req.access.isSuper) {
    return next(new AppError('Only a super admin can do this', 403));
  }
  next();
};

module.exports = {
  requirePermission,
  staffElevate,
  superAdminOnly,
  signToken,
  createSendToken,
  protect,
  restrictTo,
};