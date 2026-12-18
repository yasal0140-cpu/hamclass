import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { normalizeUniversityName } from '../src/university/university-normalization';
import { DEFAULT_SETTINGS } from '../src/settings/setting-defaults';

const prisma = new PrismaClient();

async function hashPassword(password: string) {
  return bcrypt.hash(password, 10);
}

async function grantRole(userId: string, name: string) {
  const role = await prisma.role.findUnique({ where: { name } });
  if (!role) {
    throw new Error(`Missing role ${name}; run migrations before seeding`);
  }
  await prisma.userRole.upsert({
    where: { userId_roleId: { userId, roleId: role.id } },
    update: {},
    create: { userId, roleId: role.id },
  });
}

async function main() {
  // Seed a directory of approved Iranian universities. The first entry is the
  // default used for the demo courses and ads below.
  const universityDirectory = [
    {
      slug: 'university-of-tehran',
      name: 'دانشگاه تهران',
      city: 'تهران',
      aliases: ['دانشگاه تهران', 'University of Tehran', 'Tehran University'],
    },
    {
      slug: 'semnan-university',
      name: 'دانشگاه سمنان',
      city: 'سمنان',
      aliases: ['دانشگاه سمنان', 'Semnan University'],
    },
    {
      slug: 'sharif-university-of-technology',
      name: 'دانشگاه صنعتی شریف',
      city: 'تهران',
      aliases: [
        'دانشگاه صنعتی شریف',
        'Sharif University of Technology',
        'دانشگاه شریف',
      ],
    },
    {
      slug: 'amirkabir-university-of-technology',
      name: 'دانشگاه صنعتی امیرکبیر',
      city: 'تهران',
      aliases: [
        'دانشگاه صنعتی امیرکبیر',
        'Amirkabir University of Technology',
        'دانشگاه امیرکبیر',
      ],
    },
    {
      slug: 'iran-university-of-science-and-technology',
      name: 'دانشگاه علم و صنعت ایران',
      city: 'تهران',
      aliases: [
        'دانشگاه علم و صنعت ایران',
        'Iran University of Science and Technology',
      ],
    },
    {
      slug: 'ferdowsi-university-of-mashhad',
      name: 'دانشگاه فردوسی مشهد',
      city: 'مشهد',
      aliases: ['دانشگاه فردوسی مشهد', 'Ferdowsi University of Mashhad'],
    },
    {
      slug: 'university-of-isfahan',
      name: 'دانشگاه اصفهان',
      city: 'اصفهان',
      aliases: ['دانشگاه اصفهان', 'University of Isfahan'],
    },
    {
      slug: 'shiraz-university',
      name: 'دانشگاه شیراز',
      city: 'شیراز',
      aliases: ['دانشگاه شیراز', 'Shiraz University'],
    },
    {
      slug: 'university-of-tabriz',
      name: 'دانشگاه تبریز',
      city: 'تبریز',
      aliases: ['دانشگاه تبریز', 'University of Tabriz'],
    },
    {
      slug: 'allameh-tabatabai-university',
      name: 'دانشگاه علامه طباطبایی',
      city: 'تهران',
      aliases: ['دانشگاه علامه طباطبایی', 'Allameh Tabatabai University'],
    },
    {
      slug: 'kharazmi-university',
      name: 'دانشگاه خوارزمی',
      city: 'تهران',
      aliases: ['دانشگاه خوارزمی', 'Kharazmi University'],
    },
    {
      slug: 'shahid-beheshti-university',
      name: 'دانشگاه شهید بهشتی',
      city: 'تهران',
      aliases: ['دانشگاه شهید بهشتی', 'Shahid Beheshti University'],
    },
    {
      slug: 'tarbiat-modares-university',
      name: 'دانشگاه تربیت مدرس',
      city: 'تهران',
      aliases: ['دانشگاه تربیت مدرس', 'Tarbiat Modares University'],
    },
    {
      slug: 'k-n-toosi-university-of-technology',
      name: 'دانشگاه صنعتی خواجه نصیرالدین طوسی',
      city: 'تهران',
      aliases: [
        'دانشگاه صنعتی خواجه نصیرالدین طوسی',
        'K. N. Toosi University of Technology',
        'دانشگاه خواجه نصیر',
      ],
    },
    {
      slug: 'alzahra-university',
      name: 'دانشگاه الزهرا',
      city: 'تهران',
      aliases: ['دانشگاه الزهرا', 'Alzahra University'],
    },
  ];

  const seededUniversities: { id: string; name: string }[] = [];
  for (const entry of universityDirectory) {
    const seeded = await prisma.university.upsert({
      where: { slug: entry.slug },
      update: { name: entry.name, city: entry.city, isActive: true },
      create: {
        name: entry.name,
        slug: entry.slug,
        city: entry.city,
        country: 'Iran',
        isActive: true,
      },
    });

    for (const alias of entry.aliases) {
      await prisma.universityAlias.upsert({
        where: { normalizedName: normalizeUniversityName(alias) },
        update: { name: alias, universityId: seeded.id },
        create: {
          name: alias,
          normalizedName: normalizeUniversityName(alias),
          universityId: seeded.id,
        },
      });
    }

    seededUniversities.push(seeded);
  }

  const university = seededUniversities[0];

  const calculus = await prisma.course.upsert({
    where: {
      universityId_title: {
        universityId: university.id,
        title: 'Calculus II',
      },
    },
    update: { isActive: true },
    create: {
      universityId: university.id,
      title: 'Calculus II',
      code: 'MATH-102',
    },
  });

  const physics = await prisma.course.upsert({
    where: {
      universityId_title: {
        universityId: university.id,
        title: 'Classical Mechanics',
      },
    },
    update: { isActive: true },
    create: {
      universityId: university.id,
      title: 'Classical Mechanics',
      code: 'PHYS-201',
    },
  });

  const english = await prisma.course.upsert({
    where: {
      universityId_title: {
        universityId: university.id,
        title: 'English Conversation',
      },
    },
    update: { isActive: true },
    create: {
      universityId: university.id,
      title: 'English Conversation',
      code: 'ENG-101',
    },
  });

  const programming = await prisma.course.upsert({
    where: {
      universityId_title: {
        universityId: university.id,
        title: 'Introduction to Programming',
      },
    },
    update: { isActive: true },
    create: {
      universityId: university.id,
      title: 'Introduction to Programming',
      code: 'CS-101',
    },
  });

  const stats = await prisma.course.upsert({
    where: {
      universityId_title: {
        universityId: university.id,
        title: 'Statistics and Probability',
      },
    },
    update: { isActive: true },
    create: {
      universityId: university.id,
      title: 'Statistics and Probability',
      code: 'STAT-301',
    },
  });

  const chemistry = await prisma.course.upsert({
    where: {
      universityId_title: {
        universityId: university.id,
        title: 'Organic Chemistry',
      },
    },
    update: { isActive: true },
    create: {
      universityId: university.id,
      title: 'Organic Chemistry',
      code: 'CHEM-210',
    },
  });

  const linearAlgebra = await prisma.course.upsert({
    where: {
      universityId_title: {
        universityId: university.id,
        title: 'Linear Algebra',
      },
    },
    update: { isActive: true },
    create: {
      universityId: university.id,
      title: 'Linear Algebra',
      code: 'MATH-202',
    },
  });

  const adultConfirmedAt = new Date();

  // Seed default university
  const adminUser = await prisma.user.upsert({
    where: { username: 'admin' },
    update: {
      adultConfirmedAt,
      status: 'active',
      emailVerified: true,
      university: 'دانشگاه تهران',
    },
    create: {
      id: '00000000-0000-4000-8000-000000000001',
      name: 'Admin User',
      email: 'admin@ut.ac.ir',
      username: 'admin',
      university: 'دانشگاه تهران',
      universityId: university.id,
      role: 'admin',
      passwordHash: await hashPassword('admin123'),
      emailVerified: true,
      adultConfirmedAt,
    },
  });

  // Seed sample tutor
  const tutorUser = await prisma.user.upsert({
    where: { username: 'tutor_math' },
    update: {
      adultConfirmedAt,
      status: 'active',
      emailVerified: true,
      university: 'دانشگاه تهران',
    },
    create: {
      id: '00000000-0000-4000-8000-000000000002',
      name: 'Ali Rezaei',
      email: 'ali@ut.ac.ir',
      username: 'tutor_math',
      university: 'دانشگاه تهران',
      universityId: university.id,
      major: 'Mathematics',
      biography: 'PhD candidate in Mathematics at University of Tehran, 3 years of tutoring experience. Specialized in Calculus, Algebra, and Statistics.',
      role: 'tutor',
      passwordHash: await hashPassword('tutor123'),
      emailVerified: true,
      adultConfirmedAt,
    },
  });

  // Seed sample learner
  const learnerUser = await prisma.user.upsert({
    where: { username: 'learner_physics' },
    update: {
      adultConfirmedAt,
      status: 'active',
      emailVerified: true,
      university: 'دانشگاه تهران',
    },
    create: {
      id: '00000000-0000-4000-8000-000000000003',
      name: 'Sara Khani',
      email: 'sara@ut.ac.ir',
      username: 'learner_physics',
      university: 'دانشگاه تهران',
      universityId: university.id,
      major: 'Physics',
      biography: "Master's student in Physics, looking for tutoring help in Classical Mechanics.",
      role: 'learner',
      passwordHash: await hashPassword('learner123'),
      emailVerified: true,
      adultConfirmedAt,
    },
  });

  // Demo user treated like any other account (email verification is off by default).
  const unverifiedUser = await prisma.user.upsert({
    where: { username: 'unverified_user' },
    update: {
      adultConfirmedAt,
      status: 'active',
      emailVerified: true,
      university: 'دانشگاه تهران',
    },
    create: {
      id: '00000000-0000-4000-8000-000000000004',
      name: 'Unverified User',
      email: 'unverified@ut.ac.ir',
      username: 'unverified_user',
      university: 'دانشگاه تهران',
      universityId: university.id,
      major: 'Computer Science',
      biography: 'Demo account kept for backwards-compatible credentials.',
      role: 'user',
      passwordHash: await hashPassword('unverified123'),
      emailVerified: true,
      adultConfirmedAt,
    },
  });

  // Suspended user
  const suspendedUser = await prisma.user.upsert({
    where: { username: 'suspended_user' },
    update: {
      adultConfirmedAt,
      status: 'suspended',
      moderationReason: 'Demo suspended account',
      university: 'دانشگاه تهران',
    },
    create: {
      id: '00000000-0000-4000-8000-000000000005',
      name: 'Suspended User',
      email: 'suspended@ut.ac.ir',
      username: 'suspended_user',
      university: 'دانشگاه تهران',
      universityId: university.id,
      role: 'user',
      passwordHash: await hashPassword('suspended123'),
      emailVerified: true,
      adultConfirmedAt,
      status: 'suspended',
      moderationReason: 'Demo suspended account',
    },
  });

  await grantRole(adminUser.id, 'super-admin');
  await grantRole(tutorUser.id, 'user');
  await grantRole(learnerUser.id, 'user');
  await grantRole(unverifiedUser.id, 'user');
  await grantRole(suspendedUser.id, 'user');

  // Moderator demo account (moderation queue, ad hide/reject/restore)
  const moderatorUser = await prisma.user.upsert({
    where: { username: 'moderator' },
    update: {
      adultConfirmedAt,
      status: 'active',
      emailVerified: true,
      university: 'دانشگاه تهران',
    },
    create: {
      id: '00000000-0000-4000-8000-000000000006',
      name: 'Moderator User',
      email: 'moderator@ut.ac.ir',
      username: 'moderator',
      university: 'دانشگاه تهران',
      universityId: university.id,
      role: 'user',
      passwordHash: await hashPassword('moderator123'),
      emailVerified: true,
      adultConfirmedAt,
    },
  });
  await grantRole(moderatorUser.id, 'moderator');

  // Finance-admin demo account (payouts, commission settings)
  const financeUser = await prisma.user.upsert({
    where: { username: 'finance_admin' },
    update: {
      adultConfirmedAt,
      status: 'active',
      emailVerified: true,
      university: 'دانشگاه تهران',
    },
    create: {
      id: '00000000-0000-4000-8000-000000000007',
      name: 'Finance Admin',
      email: 'finance@ut.ac.ir',
      username: 'finance_admin',
      university: 'دانشگاه تهران',
      universityId: university.id,
      role: 'user',
      passwordHash: await hashPassword('finance123'),
      emailVerified: true,
      adultConfirmedAt,
    },
  });
  await grantRole(financeUser.id, 'finance-admin');

  // Support demo account (identity checks and internal notes, no moderation).
  const supportUser = await prisma.user.upsert({
    where: { username: 'support_agent' },
    update: {
      adultConfirmedAt,
      status: 'active',
      emailVerified: true,
      university: '??????? ?????',
    },
    create: {
      id: '00000000-0000-4000-8000-000000000008',
      name: 'Support Agent',
      email: 'support@ut.ac.ir',
      username: 'support_agent',
      university: '??????? ?????',
      universityId: university.id,
      role: 'user',
      passwordHash: await hashPassword('support123'),
      emailVerified: true,
      adultConfirmedAt,
    },
  });
  await grantRole(supportUser.id, 'support');

  // Version-1 defaults for every versioned setting. Later changes append
  // versions and never rewrite these rows.
  for (const setting of DEFAULT_SETTINGS) {
    await prisma.settingVersion.upsert({
      where: { key_version: { key: setting.key, version: 1 } },
      update: {},
      create: {
        key: setting.key,
        value: setting.value,
        version: 1,
        status: 'approved',
        effectiveAt: new Date(0),
        createdById: adminUser.id,
        approvedById: adminUser.id,
        approvedAt: new Date(),
      },
    });
  }

  // Seed 10 tutoring ads owned by the tutor user
  const ads = [
    {
      courseTitle: 'Calculus II Private Tutoring',
      description: 'One-on-one Calculus II tutoring for University of Tehran students. Covers limits, derivatives, integrals, and series.',
      topics: 'Calculus, Mathematics, MATH-102',
      city: 'Tehran',
      availabilityText: 'Weekends and weekday evenings',
      level: 'Undergraduate',
      pricePerHour: 300000, // 30,000 toman
      deliveryMode: 'in_person',
      status: 'published',
    },
    {
      courseTitle: 'Classical Mechanics Help',
      description: 'Newtonian mechanics, Lagrangian, and Hamiltonian dynamics for physics majors.',
      topics: 'Physics, Mechanics, PHYS-201',
      city: 'Tehran',
      availabilityText: 'Flexible, mostly evenings',
      level: 'Undergraduate',
      pricePerHour: 250000, // 25,000 toman
      deliveryMode: 'online',
      status: 'published',
    },
    {
      courseTitle: 'English Conversation Practice',
      description: 'Improve your spoken English with a patient tutor. Focus on academic and daily conversation.',
      topics: 'English, Language, ENG-101',
      city: null,
      availabilityText: 'Weekday afternoons',
      level: 'All levels',
      pricePerHour: 150000, // 15,000 toman
      deliveryMode: 'online',
      status: 'published',
    },
    {
      courseTitle: 'Introduction to Programming',
      description: 'Learn Python and Java fundamentals. Great for CS-101 students.',
      topics: 'Programming, Python, Java, CS-101',
      city: 'Tehran',
      availabilityText: 'Weekends only',
      level: 'Beginner',
      pricePerHour: 280000, // 28,000 toman
      deliveryMode: 'both',
      status: 'published',
    },
    {
      courseTitle: 'Statistics and Probability',
      description: 'Probability distributions, hypothesis testing, and statistical inference for STAT-301.',
      topics: 'Statistics, Mathematics, STAT-301',
      city: 'Tehran',
      availabilityText: 'Thursday and Friday evenings',
      level: 'Undergraduate',
      pricePerHour: 260000, // 26,000 toman
      deliveryMode: 'in_person',
      status: 'published',
    },
    {
      courseTitle: 'Organic Chemistry Review',
      description: 'Functional groups, reaction mechanisms, and synthesis for CHEM-210.',
      topics: 'Chemistry, Organic Chemistry, CHEM-210',
      city: null,
      availabilityText: 'Saturday mornings',
      level: 'Undergraduate',
      pricePerHour: 270000, // 27,000 toman
      deliveryMode: 'online',
      status: 'published',
    },
    {
      courseTitle: 'Linear Algebra Essentials',
      description: 'Matrix operations, vector spaces, and eigenvalues for MATH-202.',
      topics: 'Mathematics, Linear Algebra, MATH-202',
      city: 'Tehran',
      availabilityText: 'Flexible',
      level: 'Undergraduate',
      pricePerHour: 240000, // 24,000 toman
      deliveryMode: 'both',
      status: 'published',
    },
    {
      courseTitle: 'Calculus II Exam Prep',
      description: 'Focused exam preparation for Calculus II final exams. Past papers and problem solving.',
      topics: 'Calculus, Exam Prep, MATH-102',
      city: 'Tehran',
      availabilityText: 'Weekday evenings',
      level: 'Undergraduate',
      pricePerHour: 320000, // 32,000 toman
      deliveryMode: 'in_person',
      status: 'published',
    },
    {
      courseTitle: 'Paused Ad - Advanced Calculus',
      description: 'This ad is paused. It will not appear in public listings but can be resumed by the owner.',
      topics: 'Calculus, Advanced',
      city: 'Tehran',
      availabilityText: 'On request',
      level: 'Advanced',
      pricePerHour: 350000, // 35,000 toman
      deliveryMode: 'online',
      status: 'paused',
    },
    {
      courseTitle: 'Hidden Ad - Discrete Math',
      description: 'This ad is hidden by an administrator. It is not visible publicly.',
      topics: 'Mathematics, Discrete Math',
      city: null,
      availabilityText: 'N/A',
      level: 'Undergraduate',
      pricePerHour: 200000, // 20,000 toman
      deliveryMode: 'online',
      status: 'hidden',
    },
  ];

  for (const adData of ads) {
    await prisma.ad.upsert({
      where: { id: `00000000-0000-4000-8000-000000000${100 + ads.indexOf(adData)}` },
      update: {
        courseTitle: adData.courseTitle,
        description: adData.description,
        topics: adData.topics,
        city: adData.city,
        availabilityText: adData.availabilityText,
        level: adData.level,
        pricePerHour: adData.pricePerHour,
        commissionSnapshot: 12,
        deliveryMode: adData.deliveryMode,
        status: adData.status,
      },
      create: {
        id: `00000000-0000-4000-8000-000000000${100 + ads.indexOf(adData)}`,
        userId: tutorUser.id,
        universityId: university.id,
        courseTitle: adData.courseTitle,
        normalizedCourseTitle: normalizeUniversityName(adData.courseTitle),
        description: adData.description,
        topics: adData.topics,
        city: adData.city,
        availabilityText: adData.availabilityText,
        level: adData.level,
        pricePerHour: adData.pricePerHour,
        commissionSnapshot: 12,
        deliveryMode: adData.deliveryMode,
        status: adData.status,
      },
    });
  }

  // ---------------------------------------------------------------------------
  // Phase 12: demo digital resource listings (original/rights-cleared content).
  // The sample files are generated here and written to the local private
  // storage directory used when S3 is disabled.
  // ---------------------------------------------------------------------------
  const RESOURCE_STORAGE_DIR = path.join(process.cwd(), 'private-storage', 'resources');

  /** Builds a small but structurally valid multi-page PDF buffer. */
  function makeDemoPdf(pages: number): Buffer {
    const objects = [
      '<</Type/Catalog/Pages 2 0 R>>',
      `<</Type/Pages/Kids[${Array.from({ length: pages }, (_, i) => `${i + 3} 0 R`).join(' ')}]/Count ${pages}>>`,
      ...Array.from(
        { length: pages },
        (_, i) =>
          `<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents ${pages + 3 + i} 0 R/Resources<<>>>>`,
      ),
      ...Array.from(
        { length: pages },
        (_, i) =>
          `<< /Length 44 >>\nstream\nBT /F1 12 Tf 72 720 Td (Demo page ${i + 1}) Tj ET\nendstream`,
      ),
    ];
    let pdf = '%PDF-1.4\n';
    const offsets: number[] = [];
    objects.forEach((body, index) => {
      offsets.push(pdf.length);
      pdf += `${index + 1} 0 obj\n${body}\nendobj\n`;
    });
    const xrefOffset = pdf.length;
    pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    for (const offset of offsets) {
      pdf += `${String(offset).padStart(10, '0')} 00000 n \n`;
    }
    pdf += `trailer\n<</Size ${objects.length + 1}/Root 1 0 R>>\nstartxref\n${xrefOffset}\n%%EOF`;
    return Buffer.from(pdf, 'latin1');
  }

  /** Cheap PDF page count from the raw bytes (safe preview metadata only). */
  function countPdfPages(buffer: Buffer): number | null {
    const text = buffer.toString('latin1');
    const matches = text.match(/\/Type\s*\/Page[^s]/g);
    if (!matches || matches.length === 0) return null;
    return matches.length;
  }

  async function seedDemoFile(data: {
    resourceId: string;
    storageKey: string;
    fileName: string;
    mimeType: string;
    buffer: Buffer;
    pageCount: number | null;
  }) {
    const filePath = path.join(RESOURCE_STORAGE_DIR, data.storageKey.replace(/^resources\//, ''));
    await fs.promises.mkdir(path.dirname(filePath), { recursive: true });
    await fs.promises.writeFile(filePath, data.buffer);

    await prisma.resourceFile.upsert({
      where: { storageKey: data.storageKey },
      update: {
        fileName: data.fileName,
        mimeType: data.mimeType,
        sizeBytes: data.buffer.length,
        pageCount: data.pageCount,
        status: 'clean',
        scanVendor: 'local',
      },
      create: {
        resourceId: data.resourceId,
        uploaderId: tutorUser.id,
        storageKey: data.storageKey,
        fileName: data.fileName,
        mimeType: data.mimeType,
        sizeBytes: data.buffer.length,
        pageCount: data.pageCount,
        checksumSha256: crypto
          .createHash('sha256')
          .update(data.buffer)
          .digest('hex'),
        status: 'clean',
        scanVendor: 'local',
      },
    });
  }

  const demoListings: {
    id: string;
    title: string;
    course: string;
    type: string;
    price: number;
    description: string;
    status: string;
    stock: number | null;
    file: {
      storageKey: string;
      fileName: string;
      mimeType: string;
      buffer: Buffer;
      pageCount: number | null;
    };
  }[] = [
    {
      id: '00000000-0000-4000-8000-000000000201',
      title: 'جزوه دست‌نویس حسابان ۲ (متن اصل خودم)',
      course: 'Calculus II',
      type: 'notes',
      price: 150000, // 15,000 toman
      description:
        'خلاصه‌نویسی دست‌نویس شخصی من از درس حسابان ۲. فقط متن اصل خودم و جزوه‌های دارای اجازه انتشار.',
      status: 'published',
      stock: null, // unlimited
      file: {
        storageKey: 'resources/demo/calculus2-notes.pdf',
        fileName: 'calculus2-notes.pdf',
        mimeType: 'application/pdf',
        buffer: makeDemoPdf(2),
        pageCount: 2,
      },
    },
    {
      id: '00000000-0000-4000-8000-000000000202',
      title: 'نمودارهای مکانیک کلاسیک (ساخته خودم)',
      course: 'Classical Mechanics',
      type: 'slides',
      price: 80000, // 8,000 toman
      description:
        'نمودارهای ترسیم‌شده توسط خودم برای درس مکانیک کلاسیک. هیچ محتوای اسکن‌شده یا آزمون لو رفته‌ای در آن نیست.',
      status: 'published',
      stock: 3,
      file: {
        storageKey: 'resources/demo/mechanics-diagram.png',
        fileName: 'mechanics-diagram.png',
        mimeType: 'image/png',
        buffer: Buffer.from(
          'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
          'base64',
        ),
        pageCount: null,
      },
    },
  ];

  const rightsAttestedAt = new Date();
  for (const listing of demoListings) {
    const previewFiles = [
      {
        fileName: listing.file.fileName,
        mimeType: listing.file.mimeType,
        sizeBytes: listing.file.buffer.length,
      },
    ];
    const resource = await prisma.resource.upsert({
      where: { id: listing.id },
      update: {
        title: listing.title,
        course: listing.course,
        type: listing.type,
        price: listing.price,
        stock: listing.stock,
        description: listing.description,
        status: listing.status,
        universityId: university.id,
        commissionSnapshot: 12,
        rightsAttestedAt,
        rightsPolicyVersion: 'resource-rights-v1',
        previewMeta: {
          title: listing.title,
          pageCount: listing.file.pageCount,
          files: previewFiles,
        },
        publishedAt: listing.status === 'published' ? rightsAttestedAt : null,
      },
      create: {
        id: listing.id,
        sellerId: tutorUser.id,
        title: listing.title,
        course: listing.course,
        type: listing.type,
        price: listing.price,
        stock: listing.stock,
        description: listing.description,
        status: listing.status,
        universityId: university.id,
        commissionSnapshot: 12,
        rightsAttestedAt,
        rightsPolicyVersion: 'resource-rights-v1',
        previewMeta: {
          title: listing.title,
          pageCount: listing.file.pageCount,
          files: previewFiles,
        },
        publishedAt: listing.status === 'published' ? rightsAttestedAt : null,
      },
    });
    await seedDemoFile({ resourceId: resource.id, ...listing.file });
  }

  console.log('✅ Database seeded successfully');
  console.log(`- Admin: ${adminUser.username} (super-admin)`);
  console.log(`- Tutor: ${tutorUser.username} (user)`);
  console.log(`- Learner: ${learnerUser.username} (user)`);
  console.log(`- Unverified (normal demo account): ${unverifiedUser.username} (email verification not required)`);
  console.log(`- Suspended: ${suspendedUser.username} (account suspended)`);
  console.log(`- Moderator: ${moderatorUser.username} (moderator)`);
  console.log(`- Finance: ${financeUser.username} (finance-admin)`);
  console.log(`- Support: ${supportUser.username} (support)`);
  console.log(`- Versioned settings: ${DEFAULT_SETTINGS.length} defaults`);
  console.log(`- Universities: ${seededUniversities.length}`);
  console.log(`- University: ${university.name} (${university.id})`);
  console.log(`- Courses: ${[calculus.title, physics.title, english.title, programming.title, stats.title, chemistry.title, linearAlgebra.title].join(', ')}`);
  console.log(`- Ads: ${ads.length} (${ads.filter(a => a.status === 'published').length} published, ${ads.filter(a => a.status === 'paused').length} paused, ${ads.filter(a => a.status === 'hidden').length} hidden)`);
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
