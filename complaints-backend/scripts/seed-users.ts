
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const password = "password123";
  const passwordHash = await bcrypt.hash(password, 10);

  // 1. Create HR Admin
  const adminEmail = "admin@twc.com";
  const admin = await prisma.user.upsert({
    where: { email: adminEmail },
    update: {
      passwordHash,
      department: "HR department",
    },
    create: {
      name: "System Admin",
      email: adminEmail,
      passwordHash,
      role: "HR",
      department: "HR department",
      company: "Tanganyika Wilderness Camps Ltd",
      lodge: "TWC HQ",
    },
  });
  console.log(`HR Admin created: ${admin.email} / ${password}`);

  // 2. Create Staff User
  const staffEmail = "staff@twc.com";
  const staff = await prisma.user.upsert({
    where: { email: staffEmail },
    update: {
      passwordHash,
    },
    create: {
      name: "Camp Manager",
      email: staffEmail,
      passwordHash,
      role: "STAFF",
      company: "Tanganyika Wilderness Camps Ltd",
      lodge: "Serengeti Migration Camp",
      staffLodgeKey: "Tanganyika Wilderness Camps Ltd::Serengeti Migration Camp"
    },
  });
  console.log(`Staff User created: ${staff.email} / ${password}`);
}

main()
  .catch((e) => {
    console.error(e);
    throw e;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
