import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaClient, Role } from "@prisma/client";
import { z } from "zod";

const seedEnvSchema = z.object({
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  SEED_ADMIN_EMAIL: z.string().trim().toLowerCase().email("SEED_ADMIN_EMAIL must be a valid email"),
  SEED_ADMIN_PASSWORD: z
    .string()
    .min(8, "SEED_ADMIN_PASSWORD must be at least 8 characters")
    .max(128, "SEED_ADMIN_PASSWORD must be at most 128 characters"),
});

const DEFAULT_AMENITIES = [
  "Wi-Fi",
  "Workspace",
  "Kitchen",
  "Laundry",
  "Housekeeping",
  "Food",
  "AC",
  "Power backup",
  "Furnished bed",
  "Wardrobe",
  "Attached washroom",
  "Drinking water",
  "Lift",
  "Parking",
  "CCTV",
  "Common spaces",
  "Gym",
];

async function main() {
  const parsed = seedEnvSchema.safeParse(process.env);
  if (!parsed.success) {
    console.error("Invalid seed environment configuration:", parsed.error.flatten().fieldErrors);
    process.exit(1);
  }

  const { SEED_ADMIN_EMAIL, SEED_ADMIN_PASSWORD } = parsed.data;
  const prisma = new PrismaClient();

  try {
    const passwordHash = await bcrypt.hash(SEED_ADMIN_PASSWORD, 12);
    const admin = await prisma.user.upsert({
      where: { email: SEED_ADMIN_EMAIL },
      update: {
        passwordHash,
        role: Role.ADMIN,
        isActive: true,
      },
      create: {
        email: SEED_ADMIN_EMAIL,
        passwordHash,
        role: Role.ADMIN,
        isActive: true,
      },
      select: {
        id: true,
        email: true,
        role: true,
        isActive: true,
      },
    });
    console.log("Seeded admin user:", admin);

    for (const name of DEFAULT_AMENITIES) {
      await prisma.amenity.upsert({
        where: { name },
        update: {},
        create: {
          name,
          isActive: true,
        },
      });
    }
    console.log(`Seeded ${DEFAULT_AMENITIES.length} default amenities.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("Failed to seed database:", err);
  process.exit(1);
});
