const jwt = require('jsonwebtoken');
const env = require('../config/environment');
const prisma = require('../config/database');
const ApiError = require('../utils/ApiError');

/**
 * Verify the `Authorization: Bearer <token>` header, load the active user and attach it to `req.user`.
 */
const authenticate = async (req, res, next) => {
  try {
    const header = req.headers.authorization || '';
    const [scheme, token] = header.split(' ');
    if (scheme !== 'Bearer' || !token) {
      throw new ApiError(401, 'Authentication required');
    }

    let payload;
    try {
      payload = jwt.verify(token, env.JWT_SECRET);
    } catch (err) {
      throw new ApiError(401, err.name === 'TokenExpiredError' ? 'Token expired, please log in again' : 'Invalid authentication token');
    }

    const userId = Number(payload.sub);
    if (!Number.isInteger(userId) || userId <= 0) {
      throw new ApiError(401, 'Invalid authentication token');
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: { role: true },
    });

    if (!user) throw new ApiError(401, 'Account no longer exists');
    if (!user.isActive) throw new ApiError(401, 'Account is deactivated');

    req.user = user;
    return next();
  } catch (err) {
    return next(err);
  }
};

/**
 * Restrict a route to the given role names. Must be used after `authenticate`.
 * @param {...string} roles
 */
const authorize = (...roles) => (req, res, next) => {
  if (!req.user) return next(new ApiError(401, 'Authentication required'));
  if (!roles.includes(req.user.role.name)) {
    return next(new ApiError(403, 'You do not have permission to perform this action'));
  }
  return next();
};

module.exports = { authenticate, authorize };
