"use server";

import { prisma } from "db";
import { checkRateLimit } from "db/rate-limit";
import bcrypt from "bcryptjs";
import { signToken } from "@/lib/auth";
import { setSessionCookie, clearSessionCookie } from "@/lib/session";
import { getAdminFor } from "@/lib/guard";
import { safeNextPath } from "@/lib/safe-next";
import { sendResetEmail, sendOtpEmail } from "@/lib/mail";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { extractIp } from "@repo/shared/request-facts";
import { randomInt } from "node:crypto";
import { randomToken, safeEqual, sha256 } from "@repo/shared/crypto";

const MAX_FAILED_ATTEMPTS = 3;
const OTP_EXPIRY_MINUTES = 5;
const MAX_OTP_GUESSES = 5;
const RESET_EXPIRY_MINUTES = 30;
const TRY_LATER = "Too many attempts. Please try again later.";
const INVALID_CREDS = "Invalid credentials";

const LOGIN_IP_LIMIT = 10;
const LOGIN_IP_WINDOW_MS = 15 * 60 * 1000;
const OTP_SEND_USER_LIMIT = 3;
const OTP_SEND_USER_WINDOW_MS = 15 * 60 * 1000;
const OTP_SEND_IP_LIMIT = 10;
const OTP_SEND_IP_WINDOW_MS = 60 * 60 * 1000;

async function authLimit(key: string, limit: number, windowMs: number): Promise<boolean> {
  const { allowed } = await checkRateLimit(key, limit, windowMs, { failOpen: false });
  return allowed;
}

async function clientIp(): Promise<string> {
  const h = await headers();
  return extractIp(h) ?? "unknown";
}

export async function login(formData: FormData) {
  const identifier = formData.get("identifier") as string;
  const password = formData.get("password") as string;
  const next = safeNextPath(formData.get("next") as string | null, "/dashboard");

  if (!identifier || !password) {
    return { error: "Username/email and password are required" };
  }

  const ip = await clientIp();
  if (!(await authLimit(`auth:login:ip:${ip}`, LOGIN_IP_LIMIT, LOGIN_IP_WINDOW_MS))) {
    return { error: TRY_LATER };
  }

  const user = identifier.includes("@")
    ? await prisma.adminUser.findUnique({ where: { email: identifier } })
    : await prisma.adminUser.findUnique({ where: { username: identifier } });

  if (!user) {
    return { error: INVALID_CREDS };
  }

  if (user.failedAttempts >= MAX_FAILED_ATTEMPTS) {
    return {
      error: "Account locked due to too many failed attempts. Please use OTP to login.",
      locked: true,
      email: user.email,
    };
  }

  const isValid = await bcrypt.compare(password, user.password);
  if (!isValid) {
    const newAttempts = user.failedAttempts + 1;
    await prisma.adminUser.update({
      where: { id: user.id },
      data: { failedAttempts: newAttempts },
    });

    if (newAttempts >= MAX_FAILED_ATTEMPTS) {
      return {
        error: "Account locked due to too many failed attempts. Please use OTP to login.",
        locked: true,
        email: user.email,
      };
    }

    return { error: INVALID_CREDS };
  }

  await prisma.adminUser.update({
    where: { id: user.id },
    data: { failedAttempts: 0, otp: null, otpExpiresAt: null, otpAttempts: 0 },
  });

  const token = await signToken({
    userId: user.id,
    email: user.email,
    role: user.role,
    sv: user.sessionVersion,
  });
  await setSessionCookie(token);
  redirect(next);
}

export async function sendLoginOtp(formData: FormData) {
  const email = formData.get("email") as string;
  if (!email) return { error: "Email is required" };

  const ip = await clientIp();
  if (!(await authLimit(`auth:otp-send:ip:${ip}`, OTP_SEND_IP_LIMIT, OTP_SEND_IP_WINDOW_MS))) {
    return { error: TRY_LATER };
  }

  const user = await prisma.adminUser.findUnique({ where: { email } });
  // same response whether or not the account exists
  if (!user || user.failedAttempts < MAX_FAILED_ATTEMPTS) {
    return { success: true };
  }

  if (!(await authLimit(`auth:otp-send:user:${user.id}`, OTP_SEND_USER_LIMIT, OTP_SEND_USER_WINDOW_MS))) {
    return { error: TRY_LATER };
  }

  const otp = randomInt(100000, 1000000).toString();
  const hashedOtp = sha256(otp);

  await prisma.adminUser.update({
    where: { id: user.id },
    data: {
      otp: hashedOtp,
      otpExpiresAt: new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000),
      otpAttempts: 0,
    },
  });

  await sendOtpEmail(user.email, otp);
  return { success: true };
}

export async function verifyLoginOtp(formData: FormData) {
  const email = formData.get("email") as string;
  const otp = formData.get("otp") as string;
  const next = safeNextPath(formData.get("next") as string | null, "/dashboard");

  if (!email || !otp) {
    return { error: "Email and OTP are required" };
  }

  const user = await prisma.adminUser.findUnique({ where: { email } });
  if (!user || !user.otp || !user.otpExpiresAt) {
    return { error: "Invalid or expired OTP" };
  }

  if (new Date() > user.otpExpiresAt) {
    await prisma.adminUser.update({
      where: { id: user.id },
      data: { otp: null, otpExpiresAt: null, otpAttempts: 0 },
    });
    return { error: "OTP has expired. Please request a new one." };
  }

  if (user.otpAttempts >= MAX_OTP_GUESSES) {
    await prisma.adminUser.update({
      where: { id: user.id },
      data: { otp: null, otpExpiresAt: null, otpAttempts: 0 },
    });
    return { error: "Too many incorrect codes. Please request a new one." };
  }

  const isValid = safeEqual(sha256(otp), user.otp);
  if (!isValid) {
    const next = user.otpAttempts + 1;
    if (next >= MAX_OTP_GUESSES) {
      await prisma.adminUser.update({
        where: { id: user.id },
        data: { otp: null, otpExpiresAt: null, otpAttempts: 0 },
      });
      return { error: "Too many incorrect codes. Please request a new one." };
    }
    await prisma.adminUser.update({
      where: { id: user.id },
      data: { otpAttempts: next },
    });
    return { error: "Invalid OTP" };
  }

  await prisma.adminUser.update({
    where: { id: user.id },
    data: { failedAttempts: 0, otp: null, otpExpiresAt: null, otpAttempts: 0 },
  });

  const token = await signToken({
    userId: user.id,
    email: user.email,
    role: user.role,
    sv: user.sessionVersion,
  });
  await setSessionCookie(token);
  redirect(next);
}

export async function changePassword(formData: FormData) {
  const admin = await getAdminFor();
  if (!admin) return { error: "Unauthorized" };

  const targetUserId = formData.get("targetUserId") as string;
  const currentPassword = formData.get("currentPassword") as string;
  const newPassword = formData.get("newPassword") as string;
  const confirmPassword = formData.get("confirmPassword") as string;

  const isOwnPassword = admin.id === targetUserId;

  if (!isOwnPassword) {
    const LEVEL: Record<string, number> = { OWNER: 3, ADMIN: 2, SUB_ADMIN: 1 };
    const target = await prisma.adminUser.findUnique({
      where: { id: targetUserId },
      select: { role: true },
    });
    if (!target) return { error: "User not found" };
    if ((LEVEL[admin.role] ?? 0) <= (LEVEL[target.role] ?? 0)) {
      return { error: "You don't have permission to change this password" };
    }
  }

  if (!newPassword || !confirmPassword) {
    return { error: "New password fields are required" };
  }

  const adminOverride = !isOwnPassword;
  if (isOwnPassword && !currentPassword) {
    return { error: "Current password is required" };
  }

  if (newPassword.length < 6) {
    return { error: "New password must be at least 6 characters" };
  }

  if (newPassword !== confirmPassword) {
    return { error: "New passwords do not match" };
  }

  if (isOwnPassword && !adminOverride) {
    const user = await prisma.adminUser.findUnique({ where: { id: targetUserId } });
    if (!user) return { error: "User not found" };

    const isValid = await bcrypt.compare(currentPassword, user.password);
    if (!isValid) return { error: "Current password is incorrect" };
  }

  const hashedPassword = await bcrypt.hash(newPassword, 10);
  const updated = await prisma.adminUser.update({
    where: { id: targetUserId },
    data: {
      password: hashedPassword,
      sessionVersion: { increment: 1 },
    },
    select: { id: true, email: true, role: true, sessionVersion: true },
  });

  if (isOwnPassword) {
    const token = await signToken({
      userId: updated.id,
      email: updated.email,
      role: updated.role,
      sv: updated.sessionVersion,
    });
    await setSessionCookie(token);
  }

  return { success: true };
}

export async function forgotPassword(formData: FormData) {
  const email = formData.get("email") as string;
  if (!email) return { error: "Email is required" };

  const user = await prisma.adminUser.findUnique({ where: { email } });
  // always succeed, no email enumeration
  if (!user) return { success: true };

  const raw = randomToken(32);
  const hash = sha256(raw);

  await prisma.adminUser.update({
    where: { id: user.id },
    data: {
      resetTokenHash: hash,
      resetTokenExpiresAt: new Date(Date.now() + RESET_EXPIRY_MINUTES * 60 * 1000),
    },
  });

  const headersList = await headers();
  const host = headersList.get("host") || "localhost:3001";
  const protocol = headersList.get("x-forwarded-proto") || "http";
  const resetUrl = `${protocol}://${host}/reset-password?token=${raw}`;

  await sendResetEmail(user.email, resetUrl);
  return { success: true };
}

export async function resetPassword(token: string, newPassword: string, confirmPassword: string) {
  if (!token) return { error: "Invalid reset link" };
  if (!newPassword || !confirmPassword) return { error: "Both fields are required" };
  if (newPassword.length < 6) return { error: "Password must be at least 6 characters" };
  if (newPassword !== confirmPassword) return { error: "Passwords do not match" };

  const hash = sha256(token);
  const user = await prisma.adminUser.findFirst({
    where: {
      resetTokenHash: hash,
      resetTokenExpiresAt: { gt: new Date() },
    },
  });

  if (!user) {
    return { error: "Reset link has expired or is invalid" };
  }

  const hashedPassword = await bcrypt.hash(newPassword, 10);
  await prisma.adminUser.update({
    where: { id: user.id },
    data: {
      password: hashedPassword,
      sessionVersion: { increment: 1 },
      failedAttempts: 0,
      otp: null,
      otpExpiresAt: null,
      otpAttempts: 0,
      resetTokenHash: null,
      resetTokenExpiresAt: null,
    },
  });

  return { success: true };
}

export async function logout() {
  await clearSessionCookie();
  redirect("/login");
}
