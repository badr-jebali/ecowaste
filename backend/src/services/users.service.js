const prisma = require('../config/database');
const ApiError = require('../utils/ApiError');
const { userDTO } = require('../utils/serializers');
const { buildMeta } = require('../utils/response');
const authService = require('./auth.service');

const list = async ({ page, limit, role, search, isActive }) => {
  const where = {};
  if (role) where.role = { name: role };
  if (isActive !== undefined) where.isActive = isActive;
  if (search) {
    where.OR = [
      { firstName: { contains: search } },
      { lastName: { contains: search } },
      { email: { contains: search } },
    ];
  }

  const [total, users] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      include: { role: true },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);

  return { items: users.map(userDTO), meta: buildMeta(total, page, limit) };
};

const getById = async (id) => {
  const user = await prisma.user.findUnique({ where: { id }, include: { role: true } });
  if (!user) throw new ApiError(404, 'User not found');
  return userDTO(user);
};

const createUser = async ({ firstName, lastName, email, password, role, phone, isActive }) => {
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) throw new ApiError(409, 'An account with this email already exists');

  const roleRecord = await prisma.role.findUnique({ where: { name: role } });
  if (!roleRecord) throw new ApiError(400, 'Invalid role');

  const passwordHash = await authService.hashPassword(password);
  const user = await prisma.user.create({
    data: {
      firstName,
      lastName,
      email,
      passwordHash,
      phone: phone ?? null,
      roleId: roleRecord.id,
      isActive: isActive ?? true,
    },
    include: { role: true },
  });
  return userDTO(user);
};

const updateUser = async (id, data, actingUser) => {
  const existing = await prisma.user.findUnique({ where: { id }, include: { role: true } });
  if (!existing) throw new ApiError(404, 'User not found');

  const updateData = {};
  if (data.firstName !== undefined) updateData.firstName = data.firstName;
  if (data.lastName !== undefined) updateData.lastName = data.lastName;
  if (data.phone !== undefined) updateData.phone = data.phone ?? null;

  if (data.email !== undefined && data.email !== existing.email) {
    const duplicate = await prisma.user.findUnique({ where: { email: data.email } });
    if (duplicate && duplicate.id !== id) {
      throw new ApiError(409, 'An account with this email already exists');
    }
    updateData.email = data.email;
  }

  const newRoleName = data.role ?? existing.role.name;
  if (data.role !== undefined && data.role !== existing.role.name) {
    const roleRecord = await prisma.role.findUnique({ where: { name: data.role } });
    if (!roleRecord) throw new ApiError(400, 'Invalid role');
    updateData.roleId = roleRecord.id;
  }

  const newIsActive = data.isActive ?? existing.isActive;
  if (data.isActive === false && id === actingUser.id) {
    throw new ApiError(409, 'You cannot deactivate your own account');
  }
  if (data.isActive !== undefined) updateData.isActive = data.isActive;

  const losesAdmin =
    existing.role.name === 'ADMIN' && existing.isActive && (newRoleName !== 'ADMIN' || newIsActive === false);
  if (losesAdmin) {
    const activeAdmins = await prisma.user.count({
      where: { isActive: true, role: { name: 'ADMIN' } },
    });
    if (activeAdmins <= 1) {
      throw new ApiError(409, 'Cannot deactivate or demote the last active administrator');
    }
  }

  const user = await prisma.user.update({ where: { id }, data: updateData, include: { role: true } });
  return userDTO(user);
};

const deactivateUser = async (id, actingUser) => {
  if (id === actingUser.id) throw new ApiError(400, 'You cannot deactivate your own account');

  const existing = await prisma.user.findUnique({ where: { id }, include: { role: true } });
  if (!existing) throw new ApiError(404, 'User not found');
  if (!existing.isActive) return userDTO(existing);

  if (existing.role.name === 'ADMIN') {
    const activeAdmins = await prisma.user.count({
      where: { isActive: true, role: { name: 'ADMIN' } },
    });
    if (activeAdmins <= 1) throw new ApiError(409, 'Cannot deactivate or demote the last active administrator');
  }

  const user = await prisma.user.update({ where: { id }, data: { isActive: false }, include: { role: true } });
  return userDTO(user);
};

/** Update the authenticated user's own profile (name and phone only). */
const updateMe = async (userId, data) => {
  const updateData = {};
  if (data.firstName !== undefined) updateData.firstName = data.firstName;
  if (data.lastName !== undefined) updateData.lastName = data.lastName;
  if (data.phone !== undefined) updateData.phone = data.phone ?? null;

  const user = await prisma.user.update({ where: { id: userId }, data: updateData, include: { role: true } });
  return userDTO(user);
};

module.exports = { list, getById, createUser, updateUser, deactivateUser, updateMe };
