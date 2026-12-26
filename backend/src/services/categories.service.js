const prisma = require('../config/database');
const ApiError = require('../utils/ApiError');
const { categoryDTO } = require('../utils/serializers');
const { buildMeta } = require('../utils/response');
const { deleteUploadByFilename, imagePathFromUrl } = require('../middleware/upload');

const assertNameAvailable = async (name, excludeId = null) => {
  const duplicate = await prisma.wasteCategory.findUnique({ where: { name } });
  if (duplicate && duplicate.id !== excludeId) {
    throw new ApiError(409, 'A category with this name already exists');
  }
};

const list = async ({ page, limit, search, includeInactive }, isAdmin) => {
  const where = {};
  if (search) where.name = { contains: search };
  if (!(isAdmin && includeInactive === true)) where.isActive = true;

  const [total, categories] = await Promise.all([
    prisma.wasteCategory.count({ where }),
    prisma.wasteCategory.findMany({
      where,
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);
  return { items: categories.map(categoryDTO), meta: buildMeta(total, page, limit) };
};

const getById = async (id, isAdmin) => {
  const category = await prisma.wasteCategory.findUnique({ where: { id } });
  if (!category || (!category.isActive && !isAdmin)) throw new ApiError(404, 'Waste category not found');
  return categoryDTO(category);
};

const create = async (data, uploadedFilename) => {
  await assertNameAvailable(data.name);
  const imagePath = uploadedFilename ?? imagePathFromUrl(data.imageUrl) ?? null;

  const category = await prisma.wasteCategory.create({
    data: {
      name: data.name,
      description: data.description,
      sortingInstructions: data.sortingInstructions,
      imagePath,
      isActive: data.isActive ?? true,
    },
  });
  return categoryDTO(category);
};

const update = async (id, data, uploadedFilename) => {
  const existing = await prisma.wasteCategory.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, 'Waste category not found');
  if (data.name !== undefined) await assertNameAvailable(data.name, id);

  const updateData = {};
  if (data.name !== undefined) updateData.name = data.name;
  if (data.description !== undefined) updateData.description = data.description;
  if (data.sortingInstructions !== undefined) updateData.sortingInstructions = data.sortingInstructions;
  if (data.isActive !== undefined) updateData.isActive = data.isActive;

  let newImagePath;
  if (uploadedFilename) newImagePath = uploadedFilename;
  else if (data.imageUrl !== undefined) newImagePath = imagePathFromUrl(data.imageUrl);
  if (newImagePath !== undefined) updateData.imagePath = newImagePath;

  const category = await prisma.wasteCategory.update({ where: { id }, data: updateData });

  // Remove the previous image file once it has been replaced by a new upload/path.
  if (newImagePath !== undefined && newImagePath !== null && existing.imagePath && existing.imagePath !== newImagePath) {
    deleteUploadByFilename(existing.imagePath);
  }

  return categoryDTO(category);
};

const remove = async (id) => {
  const existing = await prisma.wasteCategory.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, 'Waste category not found');

  const reportCount = await prisma.report.count({ where: { categoryId: id } });
  if (reportCount > 0) {
    const category = await prisma.wasteCategory.update({ where: { id }, data: { isActive: false } });
    return { deactivated: true, category: categoryDTO(category) };
  }

  await prisma.wasteCategory.delete({ where: { id } });
  if (existing.imagePath) deleteUploadByFilename(existing.imagePath);
  return { deactivated: false };
};

module.exports = { list, getById, create, update, remove };
