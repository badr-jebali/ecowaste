const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const prisma = require('../config/database');
const env = require('../config/environment');
const ApiError = require('../utils/ApiError');
const { userDTO } = require('../utils/serializers');

const BCRYPT_ROUNDS = 10;

const hashPassword = (password) => bcrypt.hash(password, BCRYPT_ROUNDS);
const verifyPassword = (password, hash) => bcrypt.compare(password, hash);

const signToken = (user) =>
  jwt.sign({ sub: String(user.id), role: user.role.name }, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN,
  });

/** Self-registration always creates a CITIZEN account. */
const register = async ({ firstName, lastName, email, password, phone }) => {
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) throw new ApiError(409, 'An account with this email already exists');

  const role = await prisma.role.findUnique({ where: { name: 'CITIZEN' } });
  if (!role) throw new Error('Database is not seeded: CITIZEN role is missing');

  const passwordHash = await hashPassword(password);
  const user = await prisma.user.create({
    data: {
      firstName,
      lastName,
      email,
      passwordHash,
      phone: phone ?? null,
      roleId: role.id,
      isActive: true,
    },
    include: { role: true },
  });

  return { token: signToken(user), user: userDTO(user) };
};

const login = async ({ email, password }) => {
  const user = await prisma.user.findUnique({ where: { email }, include: { role: true } });
  const passwordOk = user ? await verifyPassword(password, user.passwordHash) : false;
  if (!user || !passwordOk) throw new ApiError(401, 'Invalid email or password');
  if (!user.isActive) throw new ApiError(403, 'Account is deactivated');

  return { token: signToken(user), user: userDTO(user) };
};

/** Re-read the authenticated user from the database and return the API object. */
const me = async (userId) => {
  const user = await prisma.user.findUnique({ where: { id: userId }, include: { role: true } });
  if (!user) throw new ApiError(404, 'User not found');
  return userDTO(user);
};

module.exports = { register, login, me, hashPassword, signToken };
