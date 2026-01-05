import { PrismaClient } from '@prisma/client';
import { hashPassword } from '../src/lib/password';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Starting DEV USER seeding...');

  const password = 'password123';
  const passwordHash = await hashPassword(password);

  // 1. OWNER
  const ownerData = {
    email: 'owner@123',
    username: 'owner',
    passwordHash,
    displayName: 'System Owner',
    emailVerified: true,
    status: 'ACTIVE' as const,
  };

  const owner = await prisma.user.upsert({
    where: { email: ownerData.email },
    update: ownerData,
    create: ownerData,
  });

  // Assign OwnerPermission (System Owner role)
  await prisma.ownerPermission.upsert({
    where: { userId: owner.id },
    update: {},
    create: {
      userId: owner.id,
    },
  });

  console.log(`✅ Created/Updated OWNER: ${owner.email} (Role: SYSTEM OWNER)`);

  // 2. ADMIN (Global Role: USER for now)
  const adminData = {
    email: 'admin@123',
    username: 'admin',
    passwordHash,
    displayName: 'System Admin',
    emailVerified: true,
    status: 'ACTIVE' as const,
  };

  const admin = await prisma.user.upsert({
    where: { email: adminData.email },
    update: adminData,
    create: adminData,
  });

  console.log(`✅ Created/Updated ADMIN: ${admin.email} (Role: USER)`);

  // 3. REGULAR USERS
  const users = [
    { email: 'user1@123', username: 'user1', displayName: 'User One' },
    { email: 'user2@123', username: 'user2', displayName: 'User Two' },
    { email: 'user3@123', username: 'user3', displayName: 'User Three' },
  ];

  for (const userData of users) {
    const user = await prisma.user.upsert({
      where: { email: userData.email },
      update: {
        ...userData,
        passwordHash,
        emailVerified: true,
        status: 'ACTIVE' as const,
      },
      create: {
        ...userData,
        passwordHash,
        emailVerified: true,
        status: 'ACTIVE' as const,
      },
    });
    console.log(`✅ Created/Updated USER: ${user.email} (Role: USER)`);
  }

  console.log('\n✨ Seeding completed successfully!');
  console.log('❌ No tournaments created');
  console.log('❌ No clubs created');
  console.log('❌ No players created');
}

main()
  .catch((e) => {
    console.error('❌ Seeding failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
