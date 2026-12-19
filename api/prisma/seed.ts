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
    {
      id: '00000000-0000-4000-8000-000000000203',
      title: 'جزوه پیش‌نویس ریاضی عمومی ۱',
      course: 'Calculus I',
      type: 'notes',
      price: 95000, // 9,500 toman
      description:
        'پیش‌نویس جزوه دست‌نویس ریاضی عمومی ۱ که هنوز برای انتشار نهایی بازبینی نشده است.',
      status: 'draft',
      stock: null,
      file: {
        storageKey: 'resources/demo/calculus1-draft-notes.pdf',
        fileName: 'calculus1-draft-notes.pdf',
        mimeType: 'application/pdf',
        buffer: makeDemoPdf(1),
        pageCount: 1,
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

  // ---------------------------------------------------------------------------
  // Demo workflow data: bookings across the state machine, payments, ledger
  // entries, a visible review, notifications and one resource purchase. Every
  // row has a fixed UUID and is upserted so `pnpm demo:setup` is idempotent.
  // ---------------------------------------------------------------------------
  const demoId = (value: number) =>
    `00000000-0000-4000-8000-${String(value).padStart(12, '0')}`;
  const seedBase = new Date();
  seedBase.setUTCHours(0, 0, 0, 0);
  const seedAt = (days: number, hour: number, minute = 0) => {
    const date = new Date(seedBase);
    date.setUTCDate(date.getUTCDate() + days);
    date.setUTCHours(hour, minute, 0, 0);
    return date;
  };

  const learnerSnapshot = {
    id: learnerUser.id,
    name: learnerUser.name,
    username: learnerUser.username,
  };
  const tutorSnapshot = {
    id: tutorUser.id,
    name: tutorUser.name,
    username: tutorUser.username,
  };

  type SeedBookingSpec = {
    id: number;
    adIndex: number;
    status: string;
    start: Date;
    end: Date;
    message?: string;
    counterStart?: Date;
    counterEnd?: Date;
    counterPrice?: number;
    refundAmount?: number;
    tutorRelease?: number;
    learner?: 'unverified';
  };

  const seedBookingSpecs: SeedBookingSpec[] = [
    {
      id: 301,
      adIndex: 0,
      status: 'completed',
      start: seedAt(-10, 10),
      end: seedAt(-10, 11, 30),
      message: 'مرور فصل‌های سری و انتگرال برای امتحان پایان‌ترم.',
    },
    {
      id: 302,
      adIndex: 1,
      status: 'pending',
      start: seedAt(2, 12),
      end: seedAt(2, 13),
      message: 'درخواست جلسه برای مکانیک نیوتنی و لاگرانژی.',
    },
    {
      id: 303,
      adIndex: 2,
      status: 'confirmed',
      start: seedAt(3, 14),
      end: seedAt(3, 15),
    },
    {
      id: 304,
      adIndex: 3,
      status: 'payment_pending',
      start: seedAt(4, 16),
      end: seedAt(4, 17),
    },
    {
      id: 305,
      adIndex: 4,
      status: 'paid',
      start: seedAt(5, 18),
      end: seedAt(5, 19),
      message: 'تمرین‌های توزیع احتمال و آزمون فرض.',
    },
    {
      id: 306,
      adIndex: 5,
      status: 'counter_proposed',
      start: seedAt(6, 10),
      end: seedAt(6, 12),
      counterStart: seedAt(6, 12),
      counterEnd: seedAt(6, 13),
      counterPrice: ads[5].pricePerHour,
      message: 'درخواست دو ساعت مرور مکانیزم‌های واکنش.',
    },
    {
      id: 307,
      adIndex: 6,
      status: 'declined',
      start: seedAt(-2, 10),
      end: seedAt(-2, 11),
    },
    {
      id: 308,
      adIndex: 7,
      status: 'cancelled',
      start: seedAt(-3, 14),
      end: seedAt(-3, 15),
    },
    {
      id: 309,
      adIndex: 8,
      status: 'completed',
      start: seedAt(-18, 9),
      end: seedAt(-18, 10, 30),
      message: 'جلسه مرور مکانیک کلاسیک و حل تمرین‌های فصل اول.',
    },
    {
      id: 310,
      adIndex: 0,
      status: 'payment_submitted',
      start: seedAt(7, 10),
      end: seedAt(7, 11),
      learner: 'unverified',
      message: 'واریز کارت به کارت ثبت شده و در انتظار تأیید مالی است.',
    },
  ];

  const seededBookings = new Map<number, { id: string; priceTotal: number; commission: number; tutorShare: number }>();
  for (const spec of seedBookingSpecs) {
    const ad = ads[spec.adIndex];
    const adId = demoId(100 + spec.adIndex);
    const bookingId = demoId(spec.id);
    const durationMinutes = Math.round((spec.end.getTime() - spec.start.getTime()) / 60000);
    const priceTotal = Math.round((ad.pricePerHour * durationMinutes) / 60);
    const commission = Math.round(priceTotal * 0.12);
    const tutorShare = priceTotal - commission;
    const cancelled = spec.status === 'cancelled';
    const bookingLearner =
      spec.learner === 'unverified' ? unverifiedUser : learnerUser;
    const bookingLearnerSnapshot =
      spec.learner === 'unverified'
        ? {
            id: unverifiedUser.id,
            name: unverifiedUser.name,
            username: unverifiedUser.username,
          }
        : learnerSnapshot;
    const common = {
      learnerId: bookingLearner.id,
      tutorId: tutorUser.id,
      adId,
      status: spec.status,
      startTime: spec.start,
      endTime: spec.end,
      priceTotal,
      commission,
      tutorShare,
      commissionPolicySnapshot: {
        version: 'mvp-12-percent-v1',
        rateBps: 1200,
        currency: 'IRR',
      },
      learnerSnapshot: bookingLearnerSnapshot,
      tutorSnapshot,
      adSnapshot: {
        id: adId,
        courseTitle: ad.courseTitle,
        universityId: university.id,
        deliveryMode: ad.deliveryMode,
        pricePerHour: ad.pricePerHour,
      },
      priceSnapshot: { currency: 'IRR', amount: priceTotal, commission, tutorShare },
      counterStartTime: spec.counterStart ?? null,
      counterEndTime: spec.counterEnd ?? null,
      counterPrice: spec.counterPrice ?? null,
      message: spec.message ?? null,
      refundAmount: spec.refundAmount ?? (cancelled ? priceTotal : null),
      tutorRelease: spec.tutorRelease ?? null,
    };
    const seeded = await prisma.booking.upsert({
      where: { id: bookingId },
      update: common,
      create: { id: bookingId, ...common },
    });
    seededBookings.set(spec.id, {
      id: seeded.id,
      priceTotal,
      commission,
      tutorShare,
    });
  }

  // Payments linked to seeded bookings, plus one resource purchase payment.
  const seedPayments: {
    id: number;
    bookingId: {
      id: string;
      priceTotal: number;
      commission: number;
      tutorShare: number;
    };
    status: string;
    providerRef: string;
    provider?: string;
    trackingCode?: string;
    createdById?: string;
  }[] = [
    { id: 401, bookingId: seededBookings.get(301)!, status: 'released', providerRef: 'seed-payment-401' },
    { id: 402, bookingId: seededBookings.get(304)!, status: 'pending', providerRef: 'seed-payment-402' },
    { id: 403, bookingId: seededBookings.get(305)!, status: 'held', providerRef: 'seed-payment-403' },
    { id: 405, bookingId: seededBookings.get(309)!, status: 'released', providerRef: 'seed-payment-405' },
    {
      id: 406,
      bookingId: seededBookings.get(310)!,
      status: 'pending',
      provider: 'manual_card',
      providerRef: 'manual_card_seed_406',
      trackingCode: 'seed-tracking-406',
      createdById: unverifiedUser.id,
    },
  ];
  for (const spec of seedPayments) {
    const data = {
      bookingId: spec.bookingId.id,
      resourceOrderId: null,
      type: 'class',
      amount: spec.bookingId.priceTotal,
      commission: spec.bookingId.commission,
      tutorShare: spec.bookingId.tutorShare,
      status: spec.status,
      provider: spec.provider ?? 'fake',
      providerRef: spec.providerRef,
      trackingCode: spec.trackingCode ?? null,
      createdById: spec.createdById ?? learnerUser.id,
      idempotencyKey: `seed-payment-${spec.id}`,
    };
    await prisma.payment.upsert({
      where: { id: demoId(spec.id) },
      update: data,
      create: { id: demoId(spec.id), ...data },
    });
  }

  // Seeded resource purchase: pending order is created by the buyer, then a
  // payment record and an active entitlement are attached.
  const resourceOrderId = demoId(601);
  const resourcePaymentId = demoId(404);
  const resource = demoListings[0];
  const resourcePaymentData = {
    bookingId: null,
    resourceOrderId,
    type: 'resource',
    amount: resource.price,
    commission: Math.round(resource.price * 0.12),
    tutorShare: resource.price - Math.round(resource.price * 0.12),
    status: 'held',
    provider: 'fake',
    providerRef: 'seed-payment-404',
    createdById: learnerUser.id,
    idempotencyKey: 'seed-payment-404',
  };
  await prisma.payment.upsert({
    where: { id: resourcePaymentId },
    update: resourcePaymentData,
    create: { id: resourcePaymentId, ...resourcePaymentData },
  });
  const resourceOrderData = {
    buyerId: learnerUser.id,
    resourceId: resource.id,
    status: 'paid',
    price: resource.price,
    commission: Math.round(resource.price * 0.12),
    sellerShare: resource.price - Math.round(resource.price * 0.12),
    paidAt: seedAt(-1, 9),
    idempotencyKey: 'seed-resource-order-601',
    priceSnapshot: { currency: 'IRR', amount: resource.price },
    commissionPolicySnapshot: {
      version: 'resource-v1',
      ratePercent: 12,
      currency: 'IRR',
    },
    buyerSnapshot: learnerSnapshot,
    sellerSnapshot: tutorSnapshot,
    resourceSnapshot: {
      id: resource.id,
      title: resource.title,
      course: resource.course,
      type: resource.type,
    },
    createdById: learnerUser.id,
    paymentId: resourcePaymentId,
  };
  await prisma.resourceOrder.upsert({
    where: { id: resourceOrderId },
    update: resourceOrderData,
    create: { id: resourceOrderId, ...resourceOrderData },
  });
  await prisma.entitlement.upsert({
    where: { id: demoId(701) },
    update: {
      orderId: resourceOrderId,
      buyerId: learnerUser.id,
      status: 'active',
      idempotencyKey: 'seed-entitlement-701',
    },
    create: {
      id: demoId(701),
      orderId: resourceOrderId,
      buyerId: learnerUser.id,
      status: 'active',
      idempotencyKey: 'seed-entitlement-701',
    },
  });

  // Double-entry ledger rows matching the real payment confirmation/release.
  let seedAccountSequence = 801;
  const ledgerAccountIds = new Map<string, string>();
  const ledgerAccountId = async (
    code: string,
    type: string,
    userId?: string,
  ) => {
    const cached = ledgerAccountIds.get(code);
    if (cached) return cached;
    const account = await prisma.ledgerAccount.upsert({
      where: { code },
      update: { type, userId: userId ?? null },
      create: {
        id: demoId(seedAccountSequence++),
        code,
        type,
        userId: userId ?? null,
      },
    });
    ledgerAccountIds.set(code, account.id);
    return account.id;
  };
  const seedLedger = async (
    idempotencyKey: string,
    referenceType: string,
    referenceId: string,
    entries: {
      accountCode: string;
      accountType: string;
      userId?: string;
      debit: number;
      credit: number;
    }[],
  ) => {
    const existing = await prisma.ledgerTransaction.findUnique({
      where: { idempotencyKey },
    });
    if (existing) return;
    const rows = [];
    for (const entry of entries) {
      rows.push({
        accountId: await ledgerAccountId(
          entry.accountCode,
          entry.accountType,
          entry.userId,
        ),
        debit: entry.debit,
        credit: entry.credit,
      });
    }
    await prisma.ledgerTransaction.create({
      data: {
        idempotencyKey,
        referenceType,
        referenceId,
        entries: { create: rows },
      },
    });
  };
  const completedPayment = seededBookings.get(301)!;
  await seedLedger('payment-confirm:' + demoId(401), 'payment-confirm', demoId(401), [
    {
      accountCode: 'provider_clearing',
      accountType: 'asset',
      debit: completedPayment.priceTotal,
      credit: 0,
    },
    {
      accountCode: `tutor_pending:${tutorUser.id}`,
      accountType: 'liability',
      userId: tutorUser.id,
      debit: 0,
      credit: completedPayment.tutorShare,
    },
    {
      accountCode: 'platform_commission',
      accountType: 'revenue',
      debit: 0,
      credit: completedPayment.commission,
    },
  ]);
  await seedLedger('payment-release:' + demoId(401), 'payment-release', demoId(401), [
    {
      accountCode: `tutor_pending:${tutorUser.id}`,
      accountType: 'liability',
      userId: tutorUser.id,
      debit: completedPayment.tutorShare,
      credit: 0,
    },
    {
      accountCode: `tutor_withdrawable:${tutorUser.id}`,
      accountType: 'liability',
      userId: tutorUser.id,
      debit: 0,
      credit: completedPayment.tutorShare,
    },
  ]);
  const secondCompletedPayment = seededBookings.get(309)!;
  await seedLedger('payment-confirm:' + demoId(405), 'payment-confirm', demoId(405), [
    {
      accountCode: 'provider_clearing',
      accountType: 'asset',
      debit: secondCompletedPayment.priceTotal,
      credit: 0,
    },
    {
      accountCode: `tutor_pending:${tutorUser.id}`,
      accountType: 'liability',
      userId: tutorUser.id,
      debit: 0,
      credit: secondCompletedPayment.tutorShare,
    },
    {
      accountCode: 'platform_commission',
      accountType: 'revenue',
      debit: 0,
      credit: secondCompletedPayment.commission,
    },
  ]);
  await seedLedger('payment-release:' + demoId(405), 'payment-release', demoId(405), [
    {
      accountCode: `tutor_pending:${tutorUser.id}`,
      accountType: 'liability',
      userId: tutorUser.id,
      debit: secondCompletedPayment.tutorShare,
      credit: 0,
    },
    {
      accountCode: `tutor_withdrawable:${tutorUser.id}`,
      accountType: 'liability',
      userId: tutorUser.id,
      debit: 0,
      credit: secondCompletedPayment.tutorShare,
    },
  ]);
  const heldPayment = seededBookings.get(305)!;
  await seedLedger('payment-confirm:' + demoId(403), 'payment-confirm', demoId(403), [
    {
      accountCode: 'provider_clearing',
      accountType: 'asset',
      debit: heldPayment.priceTotal,
      credit: 0,
    },
    {
      accountCode: `tutor_pending:${tutorUser.id}`,
      accountType: 'liability',
      userId: tutorUser.id,
      debit: 0,
      credit: heldPayment.tutorShare,
    },
    {
      accountCode: 'platform_commission',
      accountType: 'revenue',
      debit: 0,
      credit: heldPayment.commission,
    },
  ]);

  // Visible tutor review for the completed booking.
  const reviewData = {
    bookingId: seededBookings.get(301)!.id,
    adId: demoId(100),
    tutorId: tutorUser.id,
    rating: 5,
    comment: 'توضیح مفاهیم بسیار روشن بود و تمرین‌های کاربردی کمک زیادی کرد.',
    courseSnapshot: ads[0].courseTitle,
    status: 'visible',
    deletedAt: null,
  };
  await prisma.review.upsert({
    where: { id: demoId(501) },
    update: reviewData,
    create: { id: demoId(501), ...reviewData },
  });

  // Hidden review so the moderation review queue has a realistic seeded row.
  const hiddenReviewData = {
    bookingId: seededBookings.get(309)!.id,
    adId: demoId(108),
    tutorId: tutorUser.id,
    rating: 2,
    comment: 'نمونه نظر مخفی‌شده برای صف بازبینی مدیریت.',
    courseSnapshot: ads[8].courseTitle,
    status: 'hidden',
    deletedAt: null,
    moderationReason: 'بررسی محتوای نامرتبط',
  };
  await prisma.review.upsert({
    where: { id: demoId(502) },
    update: hiddenReviewData,
    create: { id: demoId(502), ...hiddenReviewData },
  });

  // Open financial-dispute report so admin reports and finance disputes show
  // a realistic seeded case before any user submits a new report.
  const reportData = {
    reporterId: learnerUser.id,
    targetType: 'ad',
    targetId: demoId(106),
    category: 'fraud',
    severity: 'high',
    reason: 'fraud',
    explanation: 'درخواست پرداخت خارج از سامانه در توضیحات این آگهی دیده شده است.',
    targetSnapshot: {
      kind: 'ad',
      id: demoId(106),
      courseTitle: ads[6].courseTitle,
      status: ads[6].status,
    },
    status: 'open',
    resolvedAt: null,
    resolvedById: null,
    resolutionNote: null,
  };
  await prisma.report.upsert({
    where: { id: demoId(801) },
    update: reportData,
    create: { id: demoId(801), ...reportData },
  });

  // Sample notifications for learner and tutor dashboards/API clients.
  const seedNotifications = [
    {
      id: 601,
      userId: learnerUser.id,
      type: 'booking',
      title: 'درخواست کلاس شما پذیرفته شد',
      message: 'مدرس درخواست کلاس شما را پذیرفت؛ اکنون می‌توانید پرداخت را انجام دهید.',
      read: false,
    },
    {
      id: 602,
      userId: learnerUser.id,
      type: 'payment',
      title: 'پرداخت شما ثبت شد',
      message: 'پرداخت کلاس در وضعیت نگهداری قرار گرفت و پس از تأیید پایان کلاس آزاد می‌شود.',
      read: true,
    },
    {
      id: 603,
      userId: tutorUser.id,
      type: 'booking',
      title: 'درخواست کلاس جدید',
      message: 'یک دانشجو برای آگهی مکانیک کلاسیک درخواست کلاس ثبت کرده است.',
      read: false,
    },
    {
      id: 604,
      userId: tutorUser.id,
      type: 'ad_visibility',
      title: 'آگهی شما مخفی شد',
      message: 'آگهی «Hidden Ad - Discrete Math» توسط مدیریت مخفی شد.',
      read: false,
    },
  ];
  for (const notification of seedNotifications) {
    const { id, ...data } = notification;
    await prisma.notification.upsert({
      where: { id: demoId(id) },
      update: data,
      create: { id: demoId(id), ...data },
    });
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
  console.log(`- Bookings: ${seedBookingSpecs.length} demo states, ${seedPayments.length + 1} payments, ${seedNotifications.length} notifications`);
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
