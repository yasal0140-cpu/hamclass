import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { normalizeUniversityName } from '../../src/university/university-normalization';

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
  const university = await prisma.university.upsert({
    where: { slug: 'university-of-tehran' },
    update: { isActive: true },
    create: {
      name: 'University of Tehran',
      slug: 'university-of-tehran',
      city: 'Tehran',
      country: 'Iran',
      isActive: true,
    },
  });

  const universityAliases = [
    'University of Tehran',
    'Tehran University',
    'دانشگاه تهران',
  ];
  for (const name of universityAliases) {
    await prisma.universityAlias.upsert({
      where: { normalizedName: normalizeUniversityName(name) },
      update: { name, universityId: university.id },
      create: {
        name,
        normalizedName: normalizeUniversityName(name),
        universityId: university.id,
      },
    });
  }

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

  const adminPassword = await hashPassword('admin123');
  const tutorPassword = await hashPassword('tutor123');
  const learnerPassword = await hashPassword('learner123');
  const adultConfirmedAt = new Date();

  // Seed default university
  const universityOfTehran = await prisma.user.upsert({
    where: { username: 'admin' },
    update: { adultConfirmedAt },
    create: {
      id: '00000000-0000-4000-8000-000000000001',
      name: 'Admin User',
      email: 'admin@ut.ac.ir',
      username: 'admin',
      university: 'University of Tehran',
      universityId: university.id,
      role: 'admin',
      passwordHash: adminPassword,
      emailVerified: true,
      adultConfirmedAt,
    },
  });

  // Seed sample tutor
  const sampleTutor = await prisma.user.upsert({
    where: { username: 'tutor_math' },
    update: { adultConfirmedAt },
    create: {
      id: '00000000-0000-4000-8000-000000000002',
      name: 'Ali Rezaei',
      email: 'ali@ut.ac.ir',
      username: 'tutor_math',
      university: 'University of Tehran',
      universityId: university.id,
      major: 'Mathematics',
      biography: 'PhD candidate in Mathematics at University of Tehran, 3 years of tutoring experience. Specialized in Calculus, Algebra, and Statistics.',
      role: 'tutor',
      passwordHash: tutorPassword,
      emailVerified: true,
      adultConfirmedAt,
    },
  });

  // Seed sample learner
  const sampleLearner = await prisma.user.upsert({
    where: { username: 'learner_physics' },
    update: { adultConfirmedAt },
    create: {
      id: '00000000-0000-4000-8000-000000000003',
      name: 'Sara Khani',
      email: 'sara@ut.ac.ir',
      username: 'learner_physics',
      university: 'University of Tehran',
      universityId: university.id,
      major: 'Physics',
      biography: "Master's student in Physics, looking for tutoring help in Classical Mechanics.",
      role: 'learner',
      passwordHash: learnerPassword,
      emailVerified: true,
      adultConfirmedAt,
    },
  });

  await grantRole(universityOfTehran.id, 'super-admin');
  await grantRole(sampleTutor.id, 'user');
  await grantRole(sampleLearner.id, 'user');

  console.log('✅ Database seeded successfully');
  console.log(`- Admin: ${universityOfTehran.username}`);
  console.log(`- Tutor: ${sampleTutor.username}`);
  console.log(`- Learner: ${sampleLearner.username}`);
  console.log(`- University: ${university.name} (${university.id})`);
  console.log(`- Course: ${calculus.title} (${calculus.id})`);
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
