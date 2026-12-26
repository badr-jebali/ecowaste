/* eslint-disable no-console */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const dotenv = require('dotenv');
const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');

dotenv.config({ path: path.join(__dirname, '..', '.env') });

const prisma = new PrismaClient();
const UPLOAD_DIR = path.join(__dirname, '..', 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

// --- date helpers (all dates are handled in UTC) ---
const today = () => new Date().toISOString().slice(0, 10);
const addDays = (dateStr, days) => {
  const d = new Date(`${dateStr}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
const dateOnly = (dateStr) => new Date(`${dateStr}T00:00:00.000Z`);
const hoursAgo = (hours) => new Date(Date.now() - hours * 3600 * 1000);
const daysAgo = (days) => new Date(Date.now() - days * 24 * 3600 * 1000);

// --- Seeded report photos -------------------------------------------------
// Real reports upload real photographs (processed by multer). The demo seed
// generates friendly 720x480 illustrated PNGs (no binary assets in the repo):
// a sorted-waste bin, trash bags and a clean sky, in one of three colour themes.
const zlib = require('zlib');

const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

const crc32 = (buffer) => {
  let c = -1;
  for (let i = 0; i < buffer.length; i += 1) c = CRC_TABLE[(c ^ buffer[i]) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
};

const pngChunk = (type, data) => {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const typeAndData = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(typeAndData), 0);
  return Buffer.concat([length, typeAndData, crc]);
};

const encodePng = (width, height, pixels) => {
  const stride = width * 3;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (stride + 1)] = 0; // filter: none
    pixels.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type: truecolour RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
};

const hex = (value) => [1, 3, 5].map((i) => parseInt(value.slice(i, i + 2), 16));
const mix = (a, b, t) => a.map((c, i) => Math.round(c + (b[i] - c) * t));

const THEMES = {
  green: { skyTop: '#cfeeff', skyBottom: '#f1fbff', groundTop: '#a7daba', groundBottom: '#70bd92', body: '#1aa36b', lid: '#0e7c53', binLight: '#5fd3a3', accent: '#f59e0b' },
  blue: { skyTop: '#c4e2ff', skyBottom: '#eef7ff', groundTop: '#b9d5ea', groundBottom: '#84b1d3', body: '#2b7fc4', lid: '#1f5f96', binLight: '#7cb9ee', accent: '#ef4444' },
  orange: { skyTop: '#ffe3bd', skyBottom: '#fff8ee', groundTop: '#efd4ac', groundBottom: '#d6ad79', body: '#e07a2f', lid: '#ad5a1c', binLight: '#f6b177', accent: '#0ea5e9' },
};

const drawScene = (themeKey) => {
  const t = THEMES[themeKey] || THEMES.green;
  const W = 720;
  const H = 480;
  const px = Buffer.alloc(W * H * 3);
  const set = (x, y, color, alpha = 1) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const i = (y * W + x) * 3;
    px[i] = Math.round(px[i] * (1 - alpha) + color[0] * alpha);
    px[i + 1] = Math.round(px[i + 1] * (1 - alpha) + color[1] * alpha);
    px[i + 2] = Math.round(px[i + 2] * (1 - alpha) + color[2] * alpha);
  };
  const rect = (x0, y0, x1, y1, color, alpha = 1) => {
    for (let y = Math.max(0, Math.round(y0)); y < Math.min(H, Math.round(y1)); y += 1)
      for (let x = Math.max(0, Math.round(x0)); x < Math.min(W, Math.round(x1)); x += 1) set(x, y, color, alpha);
  };
  const roundRect = (x0, y0, x1, y1, r, color, alpha = 1) => {
    for (let y = Math.round(y0); y < Math.round(y1); y += 1) {
      let inset = 0;
      if (y < y0 + r) inset = r - Math.sqrt(Math.max(0, r * r - (y - y0 - r) ** 2));
      else if (y > y1 - r - 1) inset = r - Math.sqrt(Math.max(0, r * r - (y - (y1 - r - 1)) ** 2));
      rect(x0 + inset, y, x1 - inset, y + 1, color, alpha);
    }
  };
  const ellipse = (cx, cy, rx, ry, color, alpha = 1) => {
    for (let y = Math.round(cy - ry); y <= cy + ry; y += 1)
      for (let x = Math.round(cx - rx); x <= cx + rx; x += 1) {
        const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
        if (d <= 1) set(x, y, color, alpha);
      }
  };
  const circle = (cx, cy, r, color, alpha = 1) => ellipse(cx, cy, r, r, color, alpha);

  const white = hex('#ffffff');
  const dark = hex('#1f2937');

  // Sky + soft sun + clouds
  const skyTop = hex(t.skyTop);
  const skyBottom = hex(t.skyBottom);
  for (let y = 0; y < 310; y += 1) rect(0, y, W, y + 1, mix(skyTop, skyBottom, y / 310));
  circle(600, 84, 54, hex('#fff7cc'), 0.75);
  circle(600, 84, 36, hex('#ffe680'), 0.9);
  for (const [cx, cy, s] of [[120, 86, 1], [420, 60, 0.7], [300, 122, 0.55]]) {
    for (const [dx, dy, r] of [[-40, 8, 24], [0, -4, 32], [42, 6, 26], [10, 12, 26]]) circle(cx + dx * s, cy + dy * s, r * s, white, 0.85);
  }

  // Distant skyline silhouette
  for (const [x, w, h] of [[0, 58, 64], [64, 42, 96], [112, 70, 54], [188, 36, 82], [520, 46, 72], [570, 64, 100], [640, 46, 60], [690, 40, 88]]) {
    roundRect(x, 300 - h, x + w, 300, 4, mix(skyBottom, hex(t.groundBottom), 0.28), 0.65);
  }

  // Ground + sidewalk + curb
  const groundTop = hex(t.groundTop);
  const groundBottom = hex(t.groundBottom);
  for (let y = 300; y < H; y += 1) rect(0, y, W, y + 1, mix(groundTop, groundBottom, (y - 300) / (H - 300)));
  rect(0, 356, W, 398, hex('#e5e7eb'), 0.92);
  rect(0, 356, W, 360, white, 0.55);
  rect(0, 394, W, 400, hex('#9ca3af'), 0.8);
  for (let x = 40; x < W; x += 120) rect(x, 360, x + 3, 394, hex('#cbd5e1'), 0.9);

  // Soft shadows
  ellipse(360, 408, 205, 24, dark, 0.2);
  ellipse(556, 410, 86, 18, dark, 0.2);
  ellipse(122, 412, 74, 14, dark, 0.16);

  // Left trash bag
  const bagDark = hex('#475569');
  const bagMid = hex('#64748b');
  ellipse(122, 372, 60, 58, bagDark);
  roundRect(102, 300, 142, 332, 8, bagDark);
  ellipse(100, 298, 14, 10, bagMid);
  ellipse(146, 298, 14, 10, bagMid);
  ellipse(104, 352, 26, 38, white, 0.1);
  ellipse(160, 396, 12, 8, hex('#334155'), 0.6);

  // Bin body with shading and slats
  const body = hex(t.body);
  const lid = hex(t.lid);
  const light = hex(t.binLight);
  roundRect(262, 198, 478, 404, 18, body);
  roundRect(400, 199, 478, 404, 16, dark, 0.1); // right shade
  roundRect(262, 210, 288, 400, 12, light, 0.45); // left highlight
  roundRect(262, 378, 478, 404, 16, dark, 0.12); // bottom shade
  for (const x of [312, 354, 396, 438]) roundRect(x, 224, x + 9, 384, 4, dark, 0.14);
  // Handle + lid + rim
  roundRect(336, 154, 404, 182, 12, lid);
  roundRect(318, 168, 422, 180, 6, dark, 0.25);
  roundRect(244, 180, 496, 212, 12, lid);
  roundRect(244, 180, 496, 187, 10, white, 0.18);
  roundRect(252, 206, 488, 216, 6, dark, 0.22);
  // Wheels
  circle(302, 406, 22, dark);
  circle(438, 406, 22, dark);
  circle(302, 406, 9, hex('#9ca3af'));
  circle(438, 406, 9, hex('#9ca3af'));
  // White recycling emblem on the bin: small bin pictogram
  roundRect(338, 272, 402, 280, 3, white, 0.92);
  roundRect(358, 264, 382, 272, 3, white, 0.92);
  roundRect(344, 284, 396, 344, 6, white, 0.92);
  for (const x of [356, 367, 378]) roundRect(x, 292, x + 5, 334, 2, body, 0.95);

  // Right-side trash bags
  const bagA = hex('#334155');
  ellipse(552, 380, 56, 52, bagA);
  roundRect(534, 318, 570, 346, 8, bagA);
  ellipse(530, 316, 13, 9, hex('#475569'));
  ellipse(574, 316, 13, 9, hex('#475569'));
  ellipse(536, 362, 22, 32, white, 0.1);
  const bagB = hex('#0f766e');
  ellipse(628, 392, 44, 42, bagB);
  roundRect(613, 344, 643, 366, 7, bagB);
  ellipse(608, 342, 11, 8, hex('#115e59'));
  ellipse(648, 342, 11, 8, hex('#115e59'));
  ellipse(616, 378, 16, 24, white, 0.12);

  // Loose recyclables: a plastic bottle and a can
  const plastic = hex('#93c5fd');
  roundRect(508, 392, 532, 428, 6, plastic, 0.95);
  roundRect(516, 372, 524, 392, 3, plastic, 0.95);
  roundRect(514, 366, 526, 374, 2, hex('#1d4ed8'), 0.9);
  rect(508, 402, 532, 410, white, 0.5);
  const metal = hex('#cbd5e1');
  roundRect(214, 404, 244, 432, 5, metal);
  rect(214, 404, 244, 411, hex('#94a3b8'));
  rect(214, 416, 244, 424, hex(t.accent), 0.92);
  rect(222, 396, 236, 404, hex('#94a3b8'));

  return encodePng(W, H, px);
};

const writePlaceholderImage = (color) => {
  const filename = `${crypto.randomUUID()}.png`;
  const buffer = drawScene(color);
  fs.writeFileSync(path.join(UPLOAD_DIR, filename), buffer);
  return { filename, sizeBytes: buffer.length };
};

async function seedRoles() {
  const roles = [
    { name: 'CITIZEN', description: 'Citizen using the Android application' },
    { name: 'ADMIN', description: 'Administrator / manager using the web dashboard' },
    { name: 'OPERATOR', description: 'Field operator carrying out interventions' },
  ];
  for (const role of roles) {
    await prisma.role.upsert({ where: { name: role.name }, update: { description: role.description }, create: role });
  }
}

async function seedUsers(roles) {
  const hash = (password) => bcrypt.hash(password, 10);
  const users = [
    { email: 'admin@waste.local', firstName: 'Amina', lastName: 'Trabelsi', phone: '+216 70 000 001', role: 'ADMIN', password: 'Admin123!' },
    { email: 'operator@waste.local', firstName: 'Karim', lastName: 'Mansour', phone: '+216 70 000 002', role: 'OPERATOR', password: 'Operator123!' },
    { email: 'operator2@waste.local', firstName: 'Sonia', lastName: 'Khelifi', phone: '+216 70 000 003', role: 'OPERATOR', password: 'Operator123!' },
    { email: 'citizen@waste.local', firstName: 'Youssef', lastName: 'Gharbi', phone: '+216 20 000 004', role: 'CITIZEN', password: 'Citizen123!' },
    { email: 'citizen2@waste.local', firstName: 'Amira', lastName: 'Ben Ali', phone: '+216 20 000 005', role: 'CITIZEN', password: 'Citizen123!' },
  ];

  const result = {};
  for (const user of users) {
    const data = {
      firstName: user.firstName,
      lastName: user.lastName,
      phone: user.phone,
      roleId: roles[user.role].id,
      isActive: true,
      passwordHash: await hash(user.password),
    };
    result[user.email] = await prisma.user.upsert({
      where: { email: user.email },
      update: data,
      create: { email: user.email, ...data },
    });
  }
  return result;
}

async function seedCategories() {
  const categories = [
    {
      name: 'Plastic',
      description: 'Plastic bottles, containers, packaging and film.',
      sortingInstructions:
        'Rinse and empty bottles and containers, remove caps and lids where possible, flatten bottles to save space. Do not mix with food waste.',
    },
    {
      name: 'Paper & Cardboard',
      description: 'Newspapers, magazines, office paper and cardboard boxes.',
      sortingInstructions:
        'Keep paper and cardboard dry and clean. Flatten boxes and remove plastic tape, bubble wrap and packaging.',
    },
    {
      name: 'Glass',
      description: 'Glass bottles and jars.',
      sortingInstructions:
        'Rinse bottles and jars, remove caps and corks, and do not break the glass. Keep ceramics, mirrors and light bulbs out of this category.',
    },
    {
      name: 'Organic Waste',
      description: 'Food scraps and garden waste.',
      sortingInstructions:
        'Drain liquids, remove plastic bags and packaging, and use a compost bin or the dedicated organic collection point.',
    },
    {
      name: 'Metal',
      description: 'Aluminium cans, tin cans, metal lids and clean foil.',
      sortingInstructions:
        'Rinse cans, flatten them where possible and keep sharp edges safe. Keep aerosol cans and electronics out of this category.',
    },
    {
      name: 'General Waste',
      description: 'Non-recyclable household waste.',
      sortingInstructions:
        'Bag waste securely and place it in the general waste container. Never leave bags outside bins or in public spaces.',
    },
  ];

  const result = {};
  for (const category of categories) {
    result[category.name] = await prisma.wasteCategory.upsert({
      where: { name: category.name },
      update: { description: category.description, sortingInstructions: category.sortingInstructions, isActive: true },
      create: category,
    });
  }
  return result;
}

async function seedCollectionPoints() {
  const points = [
    { name: 'Centre de collecte Bab Bhar', description: 'Main recycling drop-off in the city centre.', address: 'Avenue Habib Bourguiba, Tunis', latitude: 36.8002, longitude: 10.1815, type: 'RECYCLING_CENTER' },
    { name: 'Point de collecte El Menzah', description: 'Neighbourhood collection point for paper, plastic and metal.', address: 'Avenue Hédi Chaker, El Menzah, Tunis', latitude: 36.839, longitude: 10.163, type: 'COLLECTION_POINT' },
    { name: 'Point de dépôt La Marsa', description: 'Drop-off point near the municipal market.', address: 'Avenue Habib Bourguiba, La Marsa', latitude: 36.8782, longitude: 10.3247, type: 'DROP_OFF' },
    { name: 'Déchèterie El Mourouj', description: 'Recycling centre accepting glass, metal and bulky waste.', address: 'Route de Borj Cédria, El Mourouj', latitude: 36.708, longitude: 10.228, type: 'RECYCLING_CENTER' },
    { name: 'Point de collecte Ben Arous', description: 'Collection point for recyclable household waste.', address: 'Avenue de la République, Ben Arous', latitude: 36.7531, longitude: 10.222, type: 'COLLECTION_POINT' },
    { name: 'Centre de recyclage Ariana', description: 'Recycling centre for plastic, paper and glass.', address: 'Avenue de l’Environnement, Ariana', latitude: 36.8625, longitude: 10.1956, type: 'RECYCLING_CENTER' },
  ];
  for (const point of points) {
    await prisma.collectionPoint.upsert({ where: { name: point.name }, update: point, create: point });
  }
}

async function seedSchedules(admin, categories) {
  const count = await prisma.collectionSchedule.count();
  if (count > 0) return;
  const t = today();
  const schedules = [
    { title: 'Organic waste collection — Centre Ville', area: 'Centre Ville', collectionDate: addDays(t, 2), startTime: '07:00', endTime: '11:00', wasteCategoryId: categories['Organic Waste'].id, notes: 'Leave bins outside before 07:00.' },
    { title: 'Recyclables collection — El Menzah', area: 'El Menzah', collectionDate: addDays(t, 4), startTime: '08:00', endTime: '12:00', wasteCategoryId: categories['Plastic'].id, notes: 'Plastic, paper and metal are accepted.' },
    { title: 'Glass and metal drop-off — La Marsa', area: 'La Marsa', collectionDate: addDays(t, 5), startTime: '09:00', endTime: '13:00', wasteCategoryId: categories['Glass'].id, notes: 'Bring glass jars and bottles carefully packed.' },
    { title: 'General waste collection — Ben Arous', area: 'Ben Arous', collectionDate: addDays(t, 6), startTime: '06:30', endTime: '10:30', wasteCategoryId: categories['General Waste'].id, notes: 'Household waste only, bagged securely.' },
    { title: 'Paper & cardboard collection — Ariana', area: 'Ariana', collectionDate: addDays(t, 8), startTime: '08:00', endTime: '12:00', wasteCategoryId: categories['Paper & Cardboard'].id, notes: 'Flatten boxes and keep them dry.' },
    { title: 'Organic waste collection — Le Bardo', area: 'Le Bardo', collectionDate: addDays(t, -2), startTime: '07:00', endTime: '10:00', wasteCategoryId: categories['Organic Waste'].id, notes: 'CANCELLED due to a public holiday.', status: 'CANCELLED' },
  ];
  for (const schedule of schedules) {
    await prisma.collectionSchedule.create({
      data: {
        title: schedule.title,
        area: schedule.area,
        collectionDate: dateOnly(schedule.collectionDate),
        startTime: schedule.startTime,
        endTime: schedule.endTime,
        wasteCategoryId: schedule.wasteCategoryId,
        notes: schedule.notes,
        status: schedule.status || 'SCHEDULED',
        createdById: admin.id,
      },
    });
  }
}

async function seedCampaigns(admin, users) {
  const t = today();
  const campaigns = [
    {
      title: 'Clean Beach Day — La Marsa',
      description:
        'Join volunteers and municipal staff for a morning of beach cleaning in La Marsa. Gloves, bags and refreshments are provided. Together we keep our coastline clean and raise awareness about plastic pollution.',
      startDate: addDays(t, -3),
      endDate: addDays(t, 10),
      status: 'PUBLISHED',
    },
    {
      title: 'Compost at Home Workshop',
      description:
        'A practical two-hour workshop explaining how to turn kitchen and garden waste into compost at home. Participants receive a starter guide and a small compost bin while stocks last.',
      startDate: addDays(t, -10),
      endDate: addDays(t, 20),
      status: 'PUBLISHED',
    },
    {
      title: 'Zero Plastic Week',
      description:
        'Take the challenge to reduce single-use plastics for one week. Share your progress and discover simple alternatives for shopping, eating and drinking.',
      startDate: addDays(t, -1),
      endDate: addDays(t, 6),
      status: 'PUBLISHED',
    },
    {
      title: 'School Recycling Challenge',
      description:
        'A friendly competition between local schools to collect the most recyclable paper and plastic. Registration opens soon — this campaign is still being prepared.',
      startDate: addDays(t, 15),
      endDate: addDays(t, 45),
      status: 'DRAFT',
    },
  ];

  const created = [];
  for (const campaign of campaigns) {
    let existing = await prisma.campaign.findFirst({ where: { title: campaign.title } });
    if (!existing) {
      existing = await prisma.campaign.create({
        data: {
          title: campaign.title,
          description: campaign.description,
          startDate: dateOnly(campaign.startDate),
          endDate: dateOnly(campaign.endDate),
          status: campaign.status,
          createdById: admin.id,
        },
      });
    }
    created.push(existing);
  }

  // Sample participations for the published campaigns
  for (const campaign of created.filter((c) => c.status === 'PUBLISHED')) {
    for (const email of ['citizen@waste.local', 'citizen2@waste.local']) {
      await prisma.campaignParticipant.upsert({
        where: { campaignId_userId: { campaignId: campaign.id, userId: users[email].id } },
        update: {},
        create: { campaignId: campaign.id, userId: users[email].id },
      });
    }
  }
}

async function seedObjectives(admin) {
  const year = new Date().getFullYear();
  const objectives = [
    {
      title: `Improve waste collection & awareness (${year})`,
      description: 'Sustainable cities objective: faster processing of reports and stronger citizen participation.',
      period: String(year),
      startDate: `${year}-01-01`,
      endDate: `${year}-12-31`,
      indicators: [
        { name: 'Validated reports', description: 'Number of citizen reports validated by the municipal team.', unit: 'reports', targetValue: 500, currentValue: 120 },
        { name: 'Completed field interventions', description: 'Interventions confirmed completed by field operators.', unit: 'interventions', targetValue: 300, currentValue: 75 },
        { name: 'Campaign participants', description: 'Citizens who joined an awareness campaign.', unit: 'citizens', targetValue: 400, currentValue: 96 },
        { name: 'Active collection points', description: 'Collection points currently open to the public.', unit: 'points', targetValue: 8, currentValue: 6 },
      ],
    },
    {
      title: 'Reduce uncollected waste in public areas',
      description: 'Responsible consumption and production: resolve reports quickly and clean illegal dumping sites.',
      period: String(year),
      startDate: `${year}-01-01`,
      endDate: `${year}-12-31`,
      indicators: [
        { name: 'Resolved reports', description: 'Reports marked resolved after a completed intervention.', unit: 'reports', targetValue: 250, currentValue: 54 },
      ],
    },
  ];

  for (const objective of objectives) {
    const existing = await prisma.environmentalObjective.findFirst({ where: { title: objective.title, period: objective.period } });
    if (existing) continue;
    await prisma.environmentalObjective.create({
      data: {
        title: objective.title,
        description: objective.description,
        period: objective.period,
        startDate: dateOnly(objective.startDate),
        endDate: dateOnly(objective.endDate),
        createdById: admin.id,
        indicators: {
          create: objective.indicators.map((indicator) => ({
            name: indicator.name,
            description: indicator.description,
            unit: indicator.unit,
            targetValue: indicator.targetValue,
            currentValue: indicator.currentValue,
            period: objective.period,
          })),
        },
      },
    });
  }
}

async function seedReports(users, categories) {
  const count = await prisma.report.count();
  if (count > 0) return;

  const youssef = users['citizen@waste.local'];
  const amira = users['citizen2@waste.local'];
  const karim = users['operator@waste.local'];
  const sonia = users['operator2@waste.local'];

  const samples = [
    {
      citizen: youssef,
      category: categories['Plastic'],
      description: 'Overflowing public bin next to the primary school entrance.',
      latitude: 36.8189,
      longitude: 10.1758,
      status: 'RESOLVED',
      adminNote: 'Cleaned by the municipal team.',
      assignedOperatorId: karim.id,
      createdAt: daysAgo(6),
      color: 'green',
      intervention: {
        operatorId: karim.id,
        plannedDate: addDays(today(), -5),
        status: 'COMPLETED',
        notes: 'Bin emptied and the area around it cleaned.',
        completionDate: daysAgo(4),
      },
    },
    {
      citizen: amira,
      category: categories['Paper & Cardboard'],
      description: 'Cardboard boxes dumped on the pavement near the market.',
      latitude: 36.799,
      longitude: 10.181,
      status: 'IN_PROGRESS',
      assignedOperatorId: sonia.id,
      createdAt: daysAgo(3),
      color: 'orange',
      intervention: {
        operatorId: sonia.id,
        plannedDate: addDays(today(), -1),
        status: 'IN_PROGRESS',
        notes: 'Truck scheduled; part of the cardboard has been collected.',
      },
    },
    {
      citizen: youssef,
      category: categories['Glass'],
      description: 'Broken glass bottles on the walking path in the park.',
      latitude: 36.8412,
      longitude: 10.1638,
      status: 'ASSIGNED',
      assignedOperatorId: karim.id,
      createdAt: daysAgo(2),
      color: 'blue',
      intervention: {
        operatorId: karim.id,
        plannedDate: addDays(today(), 1),
        status: 'PLANNED',
        notes: null,
      },
    },
    {
      citizen: amira,
      category: categories['Organic Waste'],
      description: 'Food waste bags left beside the collection point.',
      latitude: 36.8025,
      longitude: 10.179,
      status: 'VALIDATED',
      adminNote: 'Validated, waiting for assignment.',
      createdAt: daysAgo(1),
      color: 'green',
    },
    {
      citizen: youssef,
      category: categories['General Waste'],
      description: 'Illegal dumping of household waste bags under the bridge.',
      latitude: 36.7905,
      longitude: 10.1922,
      status: 'PENDING',
      createdAt: hoursAgo(5),
      color: 'orange',
    },
    {
      citizen: amira,
      category: categories['Metal'],
      description: 'Old metal frame abandoned near the bus stop.',
      latitude: 36.8532,
      longitude: 10.2101,
      status: 'REJECTED',
      adminNote: 'Photo does not show waste in a public area.',
      createdAt: daysAgo(4),
      color: 'blue',
    },
  ];

  for (const sample of samples) {
    const image = writePlaceholderImage(sample.color);
    const data = {
      description: sample.description,
      categoryId: sample.category.id,
      citizenId: sample.citizen.id,
      assignedOperatorId: sample.assignedOperatorId ?? null,
      latitude: sample.latitude,
      longitude: sample.longitude,
      status: sample.status,
      adminNote: sample.adminNote ?? null,
      createdAt: sample.createdAt,
      images: {
        create: [
          {
            filePath: image.filename,
            originalName: 'seed-placeholder.png',
            mimeType: 'image/png',
            sizeBytes: image.sizeBytes,
          },
        ],
      },
    };
    if (sample.intervention) {
      data.interventions = {
        create: [
          {
            operatorId: sample.intervention.operatorId,
            plannedDate: dateOnly(sample.intervention.plannedDate),
            status: sample.intervention.status,
            notes: sample.intervention.notes,
            completionDate: sample.intervention.completionDate ?? null,
            createdAt: sample.createdAt,
          },
        ],
      };
    }
    await prisma.report.create({ data });
  }
}

async function seedNotifications(users) {
  for (const user of Object.values(users)) {
    const existing = await prisma.notification.findFirst({ where: { userId: user.id, title: 'Welcome to EcoWaste' } });
    if (!existing) {
      await prisma.notification.create({
        data: {
          userId: user.id,
          title: 'Welcome to EcoWaste',
          message: 'Thank you for helping keep our city clean and sustainable.',
          type: 'SYSTEM',
        },
      });
    }
  }
}

async function main() {
  console.log('Seeding database...');
  await seedRoles();
  const roles = {};
  for (const role of await prisma.role.findMany()) roles[role.name] = role;

  const users = await seedUsers(roles);
  const categories = await seedCategories();
  await seedCollectionPoints();
  await seedSchedules(users['admin@waste.local'], categories);
  await seedCampaigns(users['admin@waste.local'], users);
  await seedObjectives(users['admin@waste.local']);
  await seedReports(users, categories);
  await seedNotifications(users);

  console.log('Seed completed.');
  console.log('Demo accounts:');
  console.log('  ADMIN     admin@waste.local     / Admin123!');
  console.log('  OPERATOR  operator@waste.local  / Operator123!');
  console.log('  OPERATOR  operator2@waste.local / Operator123!');
  console.log('  CITIZEN   citizen@waste.local   / Citizen123!');
  console.log('  CITIZEN   citizen2@waste.local  / Citizen123!');
}

if (require.main === module) {
  main()
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exitCode = 1;
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}

module.exports = { drawScene };
