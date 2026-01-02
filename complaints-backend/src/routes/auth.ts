import { Router } from "express";
import { z } from "zod";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { prisma } from "../lib/prisma";
import { signAuthToken } from "../lib/auth";
import { env } from "../config/env";
import { getEmailQueue } from "../queues/emailQueue";
import { requireAuth, type AuthedRequest } from "../middleware/auth";
import { logger } from "../lib/logger";
import { Prisma } from "@prisma/client";

export const authRouter = Router();

const authCookieOptions = {
  httpOnly: true,
  secure: env.COOKIE_SECURE,
  sameSite: env.COOKIE_SECURE ? "none" : "lax",
  path: "/",
  maxAge: 7 * 24 * 60 * 60 * 1000
} as const;

const authCookieClearOptions = {
  httpOnly: true,
  secure: env.COOKIE_SECURE,
  sameSite: env.COOKIE_SECURE ? "none" : "lax",
  path: "/"
} as const;

authRouter.post("/signup", async (req, res) => {
  // Artificial delay for UX
  await new Promise((resolve) => setTimeout(resolve, 5000));

  const body = z
    .object({
      name: z.string().min(1).max(100),
      email: z.string().email(),
      password: z
        .string()
        .min(8)
        .max(200)
        .regex(/[0-9]/, "Password must contain at least one number")
        .regex(/[a-zA-Z]/, "Password must contain at least one letter"),
      role: z.enum(["staff", "hr"]),
      company: z.string().min(1).max(200).optional(),
      lodge: z.string().min(1).max(200).optional(),
      department: z.string().min(1).max(200).optional()
    })
    .parse(req.body);

  const email = body.email.trim().toLowerCase();
  const passwordHash = await bcrypt.hash(body.password, 12);
  let staffLodgeKey: string | null = null;
  let hrDepartment: string | null = null;

  if (body.role === "staff") {
    if (!body.company || !body.lodge) {
      return res.status(400).json({ error: "ValidationError", message: "company and lodge are required for staff" });
    }
    const company = body.company.trim();
    const lodge = body.lodge.trim();
    staffLodgeKey = `${company}::${lodge}`;
    const existing = await prisma.user.findFirst({
      where: { role: "STAFF", company, lodge }
    });
    if (existing) {
      return res.status(409).json({
        error: "LodgeAlreadyRegistered",
        message: `This lodge is already registered. Please use the login page.`
      });
    }
  }
  if (body.role === "hr") {
    if (!body.department) {
      return res.status(400).json({ error: "ValidationError", message: "department is required for HR" });
    }
    hrDepartment = body.department.trim();
  }

  let user;
  try {
    const role = body.role === "hr" ? ("HR" as const) : ("STAFF" as const);
    const createData = {
      name: body.name.trim(),
      email,
      passwordHash,
      role,
      company: body.role === "hr" ? "Tanganyika Wilderness Camps Ltd" : (body.company || "").trim(),
      lodge: body.role === "hr" ? "TWC HQ" : (body.lodge || "").trim(),
      department: hrDepartment,
      ...(body.role === "staff" ? { staffLodgeKey } : { staffLodgeKey: null })
    };

    user = await prisma.user.create({
      data: {
        ...createData
      }
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      const target = (err.meta as any)?.target;
      if (Array.isArray(target) && target.includes("email")) {
        return res.status(409).json({ error: "EmailAlreadyRegistered", message: "This email is already registered." });
      }
      if (Array.isArray(target) && target.includes("staffLodgeKey")) {
        return res.status(409).json({
          error: "LodgeAlreadyRegistered",
          message: `This lodge is already registered. Please use the login page.`
        });
      }
      return res.status(409).json({ error: "AlreadyExists" });
    }
    throw err;
  }

  const token = signAuthToken(user.id);
  res.cookie("auth_token", token, authCookieOptions);

  return res.json({
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role === "HR" ? "hr" : "staff",
      company: user.company,
      lodge: user.lodge,
      department: user.department
    }
  });
});

authRouter.get("/taken-lodges", async (req, res) => {
  const company = z.string().min(1).max(200).parse(req.query.company);
  const rows = await prisma.user.findMany({
    where: { role: "STAFF", company: company.trim(), lodge: { not: null } },
    select: { lodge: true }
  });

  const items = Array.from(
    new Set(
      rows
        .map((r) => (r.lodge || "").trim())
        .filter((v) => v.length > 0)
    )
  ).sort((a, b) => a.localeCompare(b));

  return res.json({ items });
});

authRouter.post("/login", async (req, res) => {
  const body = z
    .object({
      email: z.string().email(),
      password: z.string().min(1),
      role: z.enum(["staff", "hr"]).optional(),
      department: z.string().min(1).optional()
    })
    .superRefine((val, ctx) => {
      if (val.role === "hr" && !val.department) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["department"],
          message: "department is required for HR login"
        });
      }
    })
    .parse(req.body);

  const email = body.email.trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) return res.status(401).json({ error: "InvalidCredentials" });

  if (body.role) {
    const expected = body.role === "hr" ? "HR" : "STAFF";
    if (user.role !== expected) return res.status(401).json({ error: "InvalidCredentials" });
  }

  if (body.role === "hr") {
    const expectedDept = (user.department || "").trim();
    const providedDept = (body.department || "").trim();
    if (!providedDept || expectedDept !== providedDept) {
      return res.status(401).json({ error: "InvalidCredentials" });
    }
  }

  const ok = await bcrypt.compare(body.password, user.passwordHash);
  if (!ok) return res.status(401).json({ error: "InvalidCredentials" });

  const token = signAuthToken(user.id);
  res.cookie("auth_token", token, authCookieOptions);

  return res.json({
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role === "HR" ? "hr" : "staff",
      company: user.company,
      lodge: user.lodge,
      department: user.department
    }
  });
});

authRouter.post("/logout", async (_req, res) => {
  res.clearCookie("auth_token", authCookieClearOptions);
  return res.json({ ok: true });
});

authRouter.get("/me", requireAuth, async (req: AuthedRequest, res) => {
  return res.json({ user: req.user });
});

authRouter.post("/forgot-password", async (req, res) => {
  const body = z.object({ email: z.string().email() }).parse(req.body);
  const email = body.email.trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) return res.json({ ok: true });

  const raw = crypto.randomBytes(32).toString("hex");
  const tokenHash = crypto.createHash("sha256").update(raw).digest("hex");
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

  await prisma.passwordResetToken.create({
    data: {
      userId: user.id,
      tokenHash,
      expiresAt
    }
  });

  const resetUrl = `${env.FRONTEND_ORIGIN}/forgot-password?token=${raw}&email=${encodeURIComponent(email)}`;
  try {
    await getEmailQueue().add("password_reset", { email, resetUrl }, { removeOnComplete: true, removeOnFail: true });
  } catch (err) {
    logger.warn({ err }, "email_queue_unavailable");
  }

  return res.json({ ok: true });
});

authRouter.post("/verify-reset-token", async (req, res) => {
  // Artificial delay for UX
  await new Promise((resolve) => setTimeout(resolve, 5000));

  const body = z
    .object({
      token: z.string().min(1),
      email: z.string().email()
    })
    .parse(req.body);

  const email = body.email.trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) return res.status(400).json({ error: "InvalidToken" });

  const tokenHash = crypto.createHash("sha256").update(body.token).digest("hex");
  const rec = await prisma.passwordResetToken.findFirst({
    where: { userId: user.id, tokenHash, usedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: "desc" }
  });
  if (!rec) return res.status(400).json({ error: "InvalidToken" });

  return res.json({ ok: true });
});

authRouter.post("/reset-password", async (req, res) => {
  const body = z
    .object({
      token: z.string().min(1),
      email: z.string().email(),
      newPassword: z.string().min(8).max(200)
    })
    .parse(req.body);

  const email = body.email.trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) return res.status(400).json({ error: "InvalidToken" });

  const tokenHash = crypto.createHash("sha256").update(body.token).digest("hex");
  const rec = await prisma.passwordResetToken.findFirst({
    where: { userId: user.id, tokenHash, usedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: "desc" }
  });
  if (!rec) return res.status(400).json({ error: "InvalidToken" });

  const passwordHash = await bcrypt.hash(body.newPassword, 12);
  await prisma.$transaction([
    prisma.user.update({ where: { id: user.id }, data: { passwordHash } }),
    prisma.passwordResetToken.update({ where: { id: rec.id }, data: { usedAt: new Date() } })
  ]);

  return res.json({ ok: true });
});
