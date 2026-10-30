import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function hashPassword(password: string) {
  return bcrypt.hash(password, 10);
}

async function main() {
  const adminPassword = await hashPassword('admin123');
  const tutorPassword = await hashPassword('tutor123');
  const learnerPassword = await hashPassword('learner123');

  // Seed default university
  const universityOfTehran = await prisma.user.upsert({
    where: { username: 'admin' },
    update: {},
    create: {
      id: 'user_1',
      name: 'Admin User',
      email: 'admin@ut.ac.ir',
      username: 'admin',
      university: 'University of Tehran',
      role: 'admin',
      passwordHash: adminPassword,
      emailVerified: true,
    },
  });

  // Seed sample tutor
  const sampleTutor = await prisma.user.upsert({
    where: { username: 'tutor_math' },
    update: {},
    create: {
      id: 'user_2',
      name: 'Ali Rezaei',
      email: 'ali@ut.ac.ir',
      username: 'tutor_math',
      university: 'University of Tehran',
      major: 'Mathematics',
      biography: 'PhD candidate in Mathematics at University of Tehran, 3 years of tutoring experience. Specialized in Calculus, Algebra, and Statistics.',
      role: 'tutor',
      passwordHash: tutorPassword,
      emailVerified: true,
    },
  });

  // Seed sample learner
  const sampleLearner = await prisma.user.upsert({
    where: { username: 'learner_physics' },
    update: {},
    create: {
      id: 'user_3',
      name: 'Sara Khani',
      email: 'sara@ut.ac.ir',
      username: 'learner_physics',
      university: 'University of Tehran',
      major: 'Physics',
      biography: "Master's student in Physics, looking for tutoring help in Classical Mechanics.",
      role: 'learner',
      passwordHash: learnerPassword,
      emailVerified: true,
    },
  });

  console.log('✅ Database seeded successfully');
  console.log(`- Admin: ${universityOfTehran.username}`);
  console.log(`- Tutor: ${sampleTutor.username}`);
  console.log(`- Learner: ${sampleLearner.username}`);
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
