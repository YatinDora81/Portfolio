import bcrypt from "bcryptjs";
import { prisma } from "../src/index";
import { assertSafeDatabase } from "./assert-safe-db";

assertSafeDatabase("e2e:seed");

const email = process.env.E2E_ADMIN_EMAIL;
const password = process.env.E2E_ADMIN_PASSWORD;
if (!email || !password) {
  throw new Error("E2E_ADMIN_EMAIL and E2E_ADMIN_PASSWORD are required.");
}

// Match packages/db/seed.ts: bcryptjs, cost 10, field name `password`.
const passwordHash = await bcrypt.hash(password, 10);
const username = `e2e-${email.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").slice(0, 40)}`;

// Clears the lock so a failed earlier run cannot leave the test admin locked out.
await prisma.adminUser.upsert({
  where: { email },
  update: {
    password: passwordHash,
    role: "OWNER",
    failedAttempts: 0,
    lockedUntil: null,
    otp: null,
    otpExpiresAt: null,
    otpAttempts: 0,
  },
  create: {
    email,
    username,
    password: passwordHash,
    name: "E2E Admin",
    role: "OWNER",
  },
});

const removed = await prisma.noteNode.deleteMany({ where: { title: { startsWith: "E2E " } } });
await prisma.rateLimitBucket.deleteMany();
await prisma.contactMessage.deleteMany({ where: { email: { startsWith: "e2e-" } } });
console.log(`e2e:seed done. Removed ${removed.count} old E2E notes.`);

await prisma.$disconnect();
