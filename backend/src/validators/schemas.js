const { z } = require('zod');

// ---------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------

const emptyToUndefined = (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v);

/** Optional trimmed string; empty strings become undefined. */
const optionalStr = (max, label = 'Value') =>
  z.preprocess(
    emptyToUndefined,
    z
      .string()
      .trim()
      .max(max, `${label} must be at most ${max} characters`)
      .optional()
  );

/** Required trimmed string with length bounds. */
const requiredStr = (min, max, label = 'Value') =>
  z
    .string()
    .trim()
    .min(min, `${label} must be at least ${min} characters`)
    .max(max, `${label} must be at most ${max} characters`);

/** Number that may arrive as a string (multipart forms / query strings). */
const numberField = (schema) =>
  z.preprocess((v) => {
    if (v === '' || v === null) return undefined;
    if (typeof v === 'string') return Number(v);
    return v;
  }, schema);

const idSchema = numberField(z.number().int('id must be an integer').positive('id must be a positive integer'));
const optionalId = numberField(z.number().int('Identifier must be an integer').positive('Identifier must be a positive integer').optional());

/** Boolean that may arrive as "true"/"false" strings (multipart / query strings). */
const booleanField = (schema) =>
  z.preprocess((v) => {
    if (v === 'true' || v === true) return true;
    if (v === 'false' || v === false) return false;
    return v;
  }, schema);

const optionalBool = booleanField(z.boolean().optional());

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const dateString = z
  .string()
  .trim()
  .regex(DATE_RE, 'Date must be in YYYY-MM-DD format')
  .refine((value) => {
    const d = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
  }, 'Invalid calendar date');

const optionalDate = z.preprocess(emptyToUndefined, dateString.optional());

const timeString = z.string().trim().regex(TIME_RE, 'Time must be in HH:mm (24h) format');

const idParam = z.object({ id: idSchema });
const objectiveIdParam = z.object({ objectiveId: idSchema });

const page = z.coerce.number().int('page must be an integer').min(1, 'page must be >= 1').default(1);
const limit = z.coerce.number().int('limit must be an integer').min(1, 'limit must be >= 1').max(100, 'limit must be <= 100').default(20);

const email = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, 'Email is required')
  .max(150, 'Email must be at most 150 characters')
  .regex(EMAIL_RE, 'Invalid email address');

const password = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password must be at most 72 characters');

const ROLE_NAMES = ['CITIZEN', 'ADMIN', 'OPERATOR'];
const REPORT_STATUSES = ['PENDING', 'UNDER_REVIEW', 'VALIDATED', 'ASSIGNED', 'IN_PROGRESS', 'RESOLVED', 'REJECTED'];
const INTERVENTION_STATUSES = ['PLANNED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'];
const COLLECTION_POINT_TYPES = ['RECYCLING_CENTER', 'COLLECTION_POINT', 'DROP_OFF', 'WASTE_BIN'];
const CAMPAIGN_STATUSES = ['DRAFT', 'PUBLISHED', 'DEACTIVATED'];
const SCHEDULE_STATUSES = ['SCHEDULED', 'CANCELLED'];

// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------

const registerSchema = z.object({
  firstName: requiredStr(2, 60, 'First name'),
  lastName: requiredStr(2, 60, 'Last name'),
  email,
  password,
  phone: optionalStr(30, 'Phone'),
});

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().min(1, 'Email is required'),
  password: z.string().min(1, 'Password is required'),
});

// ---------------------------------------------------------------------------
// Users
// ---------------------------------------------------------------------------

const createUserSchema = z.object({
  firstName: requiredStr(2, 60, 'First name'),
  lastName: requiredStr(2, 60, 'Last name'),
  email,
  password,
  role: z.enum(ROLE_NAMES, { message: 'Role must be one of CITIZEN, ADMIN, OPERATOR' }),
  phone: optionalStr(30, 'Phone'),
  isActive: optionalBool,
});

const userEditableFields = {
  firstName: requiredStr(2, 60, 'First name'),
  lastName: requiredStr(2, 60, 'Last name'),
  email,
  phone: optionalStr(30, 'Phone'),
  role: z.enum(ROLE_NAMES, { message: 'Role must be one of CITIZEN, ADMIN, OPERATOR' }),
  isActive: booleanField(z.boolean()),
};

const updateUserSchema = z.object(userEditableFields).partial();

const updateMeSchema = z
  .object({
    firstName: requiredStr(2, 60, 'First name'),
    lastName: requiredStr(2, 60, 'Last name'),
    phone: optionalStr(30, 'Phone'),
  })
  .partial();

const listUsersQuery = z.object({
  page,
  limit,
  role: z.preprocess(emptyToUndefined, z.enum(ROLE_NAMES).optional()),
  search: optionalStr(150, 'Search'),
  isActive: optionalBool,
});

// ---------------------------------------------------------------------------
// Categories
// ---------------------------------------------------------------------------

const categoryFields = {
  name: requiredStr(2, 100, 'Name'),
  description: requiredStr(5, 5000, 'Description'),
  sortingInstructions: requiredStr(5, 5000, 'Sorting instructions'),
  imageUrl: optionalStr(500, 'Image URL'),
  isActive: booleanField(z.boolean()),
};

const createCategorySchema = z.object({
  ...categoryFields,
  isActive: booleanField(z.boolean().optional()),
});

const updateCategorySchema = z.object(categoryFields).partial();

const categoryListQuery = z.object({
  page,
  limit,
  search: optionalStr(100, 'Search'),
  includeInactive: optionalBool,
});

// ---------------------------------------------------------------------------
// Collection points
// ---------------------------------------------------------------------------

const latitude = numberField(z.number({ message: 'Latitude must be a number' }).min(-90, 'Latitude must be between -90 and 90').max(90, 'Latitude must be between -90 and 90'));
const longitude = numberField(z.number({ message: 'Longitude must be a number' }).min(-180, 'Longitude must be between -180 and 180').max(180, 'Longitude must be between -180 and 180'));

const collectionPointFields = {
  name: requiredStr(2, 150, 'Name'),
  description: optionalStr(2000, 'Description'),
  address: requiredStr(3, 255, 'Address'),
  latitude,
  longitude,
  type: z.enum(COLLECTION_POINT_TYPES, { message: `Type must be one of ${COLLECTION_POINT_TYPES.join(', ')}` }),
  isActive: booleanField(z.boolean()),
};

const createCollectionPointSchema = z.object({
  ...collectionPointFields,
  isActive: booleanField(z.boolean().optional()),
});

const updateCollectionPointSchema = z.object(collectionPointFields).partial();

const collectionPointListQuery = z
  .object({
    page,
    limit,
    search: optionalStr(150, 'Search'),
    type: z.preprocess(emptyToUndefined, z.enum(COLLECTION_POINT_TYPES).optional()),
    active: z.preprocess(emptyToUndefined, z.enum(['true', 'false', 'all']).optional()),
    nearLat: z.preprocess(emptyToUndefined, z.coerce.number().min(-90, 'nearLat must be between -90 and 90').max(90, 'nearLat must be between -90 and 90').optional()),
    nearLng: z.preprocess(emptyToUndefined, z.coerce.number().min(-180, 'nearLng must be between -180 and 180').max(180, 'nearLng must be between -180 and 180').optional()),
    radiusKm: z.preprocess(emptyToUndefined, z.coerce.number().min(0.1, 'radiusKm must be at least 0.1').max(100, 'radiusKm must be at most 100').optional()),
  })
  .superRefine((value, ctx) => {
    const hasLat = value.nearLat !== undefined;
    const hasLng = value.nearLng !== undefined;
    if (hasLat !== hasLng) {
      ctx.addIssue({
        code: 'custom',
        path: [hasLat ? 'nearLng' : 'nearLat'],
        message: 'nearLat and nearLng must be provided together',
      });
    }
  });

// ---------------------------------------------------------------------------
// Collection schedules
// ---------------------------------------------------------------------------

const scheduleFields = {
  title: requiredStr(2, 150, 'Title'),
  area: requiredStr(2, 150, 'Area'),
  collectionDate: dateString,
  startTime: timeString,
  endTime: timeString,
  wasteCategoryId: optionalId,
  notes: optionalStr(2000, 'Notes'),
};

const createScheduleSchema = z
  .object(scheduleFields)
  .superRefine((value, ctx) => {
    if (value.startTime >= value.endTime) {
      ctx.addIssue({ code: 'custom', path: ['endTime'], message: 'endTime must be after startTime' });
    }
  });

const updateScheduleSchema = z
  .object({
    ...scheduleFields,
    status: z.enum(SCHEDULE_STATUSES, { message: 'Status must be SCHEDULED or CANCELLED' }),
  })
  .partial()
  .superRefine((value, ctx) => {
    if (value.startTime && value.endTime && value.startTime >= value.endTime) {
      ctx.addIssue({ code: 'custom', path: ['endTime'], message: 'endTime must be after startTime' });
    }
  });

const scheduleListQuery = z
  .object({
    page,
    limit,
    from: optionalDate,
    to: optionalDate,
    area: optionalStr(150, 'Area'),
    categoryId: optionalId,
    status: z.preprocess(emptyToUndefined, z.enum(SCHEDULE_STATUSES).optional()),
    upcoming: optionalBool,
    search: optionalStr(150, 'Search'),
  })
  .superRefine((value, ctx) => {
    if (value.from && value.to && value.from > value.to) {
      ctx.addIssue({ code: 'custom', path: ['to'], message: 'to must be on or after from' });
    }
  });

// ---------------------------------------------------------------------------
// Reports
// ---------------------------------------------------------------------------

const createReportSchema = z.object({
  categoryId: numberField(z.number({ message: 'categoryId must be a number' }).int('categoryId must be an integer').positive('categoryId must be a positive integer')),
  description: optionalStr(1000, 'Description'),
  latitude,
  longitude,
});

const reportListQuery = z
  .object({
    page,
    limit,
    status: z.preprocess(emptyToUndefined, z.enum(REPORT_STATUSES).optional()),
    categoryId: optionalId,
    search: optionalStr(150, 'Search'),
    from: optionalDate,
    to: optionalDate,
  })
  .superRefine((value, ctx) => {
    if (value.from && value.to && value.from > value.to) {
      ctx.addIssue({ code: 'custom', path: ['to'], message: 'to must be on or after from' });
    }
  });

const updateReportStatusSchema = z.object({
  status: z.enum(REPORT_STATUSES, { message: `Status must be one of ${REPORT_STATUSES.join(', ')}` }),
  note: optionalStr(2000, 'Note'),
});

// ---------------------------------------------------------------------------
// Interventions
// ---------------------------------------------------------------------------

const createInterventionSchema = z.object({
  reportId: numberField(z.number({ message: 'reportId must be a number' }).int('reportId must be an integer').positive('reportId must be a positive integer')),
  operatorId: numberField(z.number({ message: 'operatorId must be a number' }).int('operatorId must be an integer').positive('operatorId must be a positive integer')),
  plannedDate: dateString,
  notes: optionalStr(2000, 'Notes'),
});

const updateInterventionSchema = z
  .object({
    operatorId: numberField(z.number().int('operatorId must be an integer').positive('operatorId must be a positive integer')),
    plannedDate: dateString,
    notes: optionalStr(2000, 'Notes'),
  })
  .partial();

const updateInterventionStatusSchema = z.object({
  status: z.enum(INTERVENTION_STATUSES, { message: `Status must be one of ${INTERVENTION_STATUSES.join(', ')}` }),
  notes: optionalStr(2000, 'Notes'),
});

const addInterventionNoteSchema = z.object({
  notes: z
    .string({ message: 'Notes are required' })
    .trim()
    .min(1, 'Notes are required')
    .max(2000, 'Notes must be at most 2000 characters'),
});

const interventionListQuery = z.object({
  page,
  limit,
  status: z.preprocess(emptyToUndefined, z.enum(INTERVENTION_STATUSES).optional()),
  operatorId: optionalId,
  reportId: optionalId,
  search: optionalStr(150, 'Search'),
});

// ---------------------------------------------------------------------------
// Campaigns
// ---------------------------------------------------------------------------

const campaignFields = {
  title: requiredStr(3, 150, 'Title'),
  description: requiredStr(10, 5000, 'Description'),
  startDate: dateString,
  endDate: dateString,
  imageUrl: optionalStr(500, 'Image URL'),
  status: z.enum(CAMPAIGN_STATUSES, { message: `Status must be one of ${CAMPAIGN_STATUSES.join(', ')}` }),
};

const withCampaignDateCheck = (schema) =>
  schema.superRefine((value, ctx) => {
    if (value.startDate && value.endDate && value.startDate > value.endDate) {
      ctx.addIssue({ code: 'custom', path: ['endDate'], message: 'endDate must be on or after startDate' });
    }
  });

const createCampaignSchema = withCampaignDateCheck(
  z.object({
    ...campaignFields,
    status: z.enum(CAMPAIGN_STATUSES, { message: `Status must be one of ${CAMPAIGN_STATUSES.join(', ')}` }).optional(),
  })
);

const updateCampaignSchema = withCampaignDateCheck(z.object(campaignFields).partial());

const campaignListQuery = z.object({
  page,
  limit,
  status: z.preprocess(emptyToUndefined, z.enum(CAMPAIGN_STATUSES).optional()),
  search: optionalStr(150, 'Search'),
});

// ---------------------------------------------------------------------------
// Environmental objectives & indicators
// ---------------------------------------------------------------------------

const indicatorFields = {
  name: requiredStr(2, 150, 'Name'),
  description: optionalStr(1000, 'Description'),
  unit: optionalStr(50, 'Unit'),
  targetValue: numberField(z.number({ message: 'targetValue must be a number' }).positive('targetValue must be greater than 0')),
  currentValue: numberField(z.number({ message: 'currentValue must be a number' }).min(0, 'currentValue must be >= 0')),
  period: optionalStr(50, 'Period'),
};

const createIndicatorSchema = z.object({
  ...indicatorFields,
  currentValue: numberField(z.number({ message: 'currentValue must be a number' }).min(0, 'currentValue must be >= 0').optional()),
});

const updateIndicatorSchema = z.object(indicatorFields).partial();

const objectiveFields = {
  title: requiredStr(3, 150, 'Title'),
  description: optionalStr(2000, 'Description'),
  period: requiredStr(1, 50, 'Period'),
  startDate: optionalDate,
  endDate: optionalDate,
};

const withObjectiveDateCheck = (schema) =>
  schema.superRefine((value, ctx) => {
    if (value.startDate && value.endDate && value.startDate > value.endDate) {
      ctx.addIssue({ code: 'custom', path: ['endDate'], message: 'endDate must be on or after startDate' });
    }
  });

const createObjectiveSchema = withObjectiveDateCheck(
  z.object({
    ...objectiveFields,
    indicators: z.array(createIndicatorSchema).max(20, 'At most 20 indicators can be created at once').optional(),
  })
);

const updateObjectiveSchema = withObjectiveDateCheck(z.object(objectiveFields).partial());

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------

const notificationListQuery = z.object({
  page,
  limit,
  unread: optionalBool,
});

const paginationQuery = z.object({ page, limit });

module.exports = {
  idParam,
  objectiveIdParam,
  paginationQuery,
  registerSchema,
  loginSchema,
  createUserSchema,
  updateUserSchema,
  updateMeSchema,
  listUsersQuery,
  createCategorySchema,
  updateCategorySchema,
  categoryListQuery,
  createCollectionPointSchema,
  updateCollectionPointSchema,
  collectionPointListQuery,
  createScheduleSchema,
  updateScheduleSchema,
  scheduleListQuery,
  createReportSchema,
  reportListQuery,
  updateReportStatusSchema,
  createInterventionSchema,
  updateInterventionSchema,
  updateInterventionStatusSchema,
  addInterventionNoteSchema,
  interventionListQuery,
  createCampaignSchema,
  updateCampaignSchema,
  campaignListQuery,
  createObjectiveSchema,
  updateObjectiveSchema,
  createIndicatorSchema,
  updateIndicatorSchema,
  notificationListQuery,
};
