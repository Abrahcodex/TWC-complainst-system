"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.authRouter = void 0;
const express_1 = require("express");
const zod_1 = require("zod");
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const crypto_1 = __importDefault(require("crypto"));
const prisma_1 = require("../lib/prisma");
const auth_1 = require("../lib/auth");
const env_1 = require("../config/env");
const emailQueue_1 = require("../queues/emailQueue");
const auth_2 = require("../middleware/auth");
const logger_1 = require("../lib/logger");
const client_1 = require("@prisma/client");
exports.authRouter = (0, express_1.Router)();
const authCookieOptions = {
    httpOnly: true,
    secure: env_1.env.COOKIE_SECURE,
    sameSite: env_1.env.COOKIE_SECURE ? "none" : "lax",
    path: "/",
    maxAge: 7 * 24 * 60 * 60 * 1000
};
const authCookieClearOptions = {
    httpOnly: true,
    secure: env_1.env.COOKIE_SECURE,
    sameSite: env_1.env.COOKIE_SECURE ? "none" : "lax",
    path: "/"
};
exports.authRouter.post("/signup", async (req, res) => {
    // Artificial delay for UX
    await new Promise((resolve) => setTimeout(resolve, 5000));
    const body = zod_1.z
        .object({
        name: zod_1.z.string().min(1).max(100),
        email: zod_1.z.string().email(),
        password: zod_1.z
            .string()
            .min(8)
            .max(200)
            .regex(/[0-9]/, "Password must contain at least one number")
            .regex(/[a-zA-Z]/, "Password must contain at least one letter"),
        role: zod_1.z.enum(["staff", "hr"]),
        company: zod_1.z.string().min(1).max(200).optional(),
        lodge: zod_1.z.string().min(1).max(200).optional(),
        department: zod_1.z.string().min(1).max(200).optional()
    })
        .parse(req.body);
    const email = body.email.trim().toLowerCase();
    const passwordHash = await bcryptjs_1.default.hash(body.password, 12);
    let staffLodgeKey = null;
    let hrDepartment = null;
    if (body.role === "staff") {
        if (!body.company || !body.lodge) {
            return res.status(400).json({ error: "ValidationError", message: "company and lodge are required for staff" });
        }
        const company = body.company.trim();
        const lodge = body.lodge.trim();
        staffLodgeKey = `${company}::${lodge}`;
        const existing = await prisma_1.prisma.user.findFirst({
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
        const role = body.role === "hr" ? "HR" : "STAFF";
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
        user = await prisma_1.prisma.user.create({
            data: {
                ...createData
            }
        });
    }
    catch (err) {
        if (err instanceof client_1.Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
            const target = err.meta?.target;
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
    const token = (0, auth_1.signAuthToken)(user.id);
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
exports.authRouter.get("/taken-lodges", async (req, res) => {
    const company = zod_1.z.string().min(1).max(200).parse(req.query.company);
    const rows = await prisma_1.prisma.user.findMany({
        where: { role: "STAFF", company: company.trim(), lodge: { not: null } },
        select: { lodge: true }
    });
    const items = Array.from(new Set(rows
        .map((r) => (r.lodge || "").trim())
        .filter((v) => v.length > 0))).sort((a, b) => a.localeCompare(b));
    return res.json({ items });
});
exports.authRouter.post("/login", async (req, res) => {
    const body = zod_1.z
        .object({
        email: zod_1.z.string().email(),
        password: zod_1.z.string().min(1),
        role: zod_1.z.enum(["staff", "hr"]).optional(),
        department: zod_1.z.string().min(1).optional()
    })
        .superRefine((val, ctx) => {
        if (val.role === "hr" && !val.department) {
            ctx.addIssue({
                code: zod_1.z.ZodIssueCode.custom,
                path: ["department"],
                message: "department is required for HR login"
            });
        }
    })
        .parse(req.body);
    const email = body.email.trim().toLowerCase();
    const user = await prisma_1.prisma.user.findUnique({ where: { email } });
    if (!user)
        return res.status(401).json({ error: "InvalidCredentials" });
    if (body.role) {
        const expected = body.role === "hr" ? "HR" : "STAFF";
        if (user.role !== expected)
            return res.status(401).json({ error: "InvalidCredentials" });
    }
    if (body.role === "hr") {
        const expectedDept = (user.department || "").trim();
        const providedDept = (body.department || "").trim();
        if (!providedDept || expectedDept !== providedDept) {
            return res.status(401).json({ error: "InvalidCredentials" });
        }
    }
    const ok = await bcryptjs_1.default.compare(body.password, user.passwordHash);
    if (!ok)
        return res.status(401).json({ error: "InvalidCredentials" });
    const token = (0, auth_1.signAuthToken)(user.id);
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
exports.authRouter.post("/logout", async (_req, res) => {
    res.clearCookie("auth_token", authCookieClearOptions);
    return res.json({ ok: true });
});
exports.authRouter.get("/me", auth_2.requireAuth, async (req, res) => {
    return res.json({ user: req.user });
});
exports.authRouter.post("/forgot-password", async (req, res) => {
    const body = zod_1.z.object({ email: zod_1.z.string().email() }).parse(req.body);
    const email = body.email.trim().toLowerCase();
    const user = await prisma_1.prisma.user.findUnique({ where: { email } });
    if (!user)
        return res.json({ ok: true });
    const raw = crypto_1.default.randomBytes(32).toString("hex");
    const tokenHash = crypto_1.default.createHash("sha256").update(raw).digest("hex");
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000);
    await prisma_1.prisma.passwordResetToken.create({
        data: {
            userId: user.id,
            tokenHash,
            expiresAt
        }
    });
    const resetUrl = `${env_1.env.FRONTEND_ORIGIN}/forgot-password?token=${raw}&email=${encodeURIComponent(email)}`;
    try {
        await (0, emailQueue_1.getEmailQueue)().add("password_reset", { email, resetUrl }, { removeOnComplete: true, removeOnFail: true });
    }
    catch (err) {
        logger_1.logger.warn({ err }, "email_queue_unavailable");
    }
    return res.json({ ok: true });
});
exports.authRouter.post("/verify-reset-token", async (req, res) => {
    // Artificial delay for UX
    await new Promise((resolve) => setTimeout(resolve, 5000));
    const body = zod_1.z
        .object({
        token: zod_1.z.string().min(1),
        email: zod_1.z.string().email()
    })
        .parse(req.body);
    const email = body.email.trim().toLowerCase();
    const user = await prisma_1.prisma.user.findUnique({ where: { email } });
    if (!user)
        return res.status(400).json({ error: "InvalidToken" });
    const tokenHash = crypto_1.default.createHash("sha256").update(body.token).digest("hex");
    const rec = await prisma_1.prisma.passwordResetToken.findFirst({
        where: { userId: user.id, tokenHash, usedAt: null, expiresAt: { gt: new Date() } },
        orderBy: { createdAt: "desc" }
    });
    if (!rec)
        return res.status(400).json({ error: "InvalidToken" });
    return res.json({ ok: true });
});
exports.authRouter.post("/reset-password", async (req, res) => {
    const body = zod_1.z
        .object({
        token: zod_1.z.string().min(1),
        email: zod_1.z.string().email(),
        newPassword: zod_1.z.string().min(8).max(200)
    })
        .parse(req.body);
    const email = body.email.trim().toLowerCase();
    const user = await prisma_1.prisma.user.findUnique({ where: { email } });
    if (!user)
        return res.status(400).json({ error: "InvalidToken" });
    const tokenHash = crypto_1.default.createHash("sha256").update(body.token).digest("hex");
    const rec = await prisma_1.prisma.passwordResetToken.findFirst({
        where: { userId: user.id, tokenHash, usedAt: null, expiresAt: { gt: new Date() } },
        orderBy: { createdAt: "desc" }
    });
    if (!rec)
        return res.status(400).json({ error: "InvalidToken" });
    const passwordHash = await bcryptjs_1.default.hash(body.newPassword, 12);
    await prisma_1.prisma.$transaction([
        prisma_1.prisma.user.update({ where: { id: user.id }, data: { passwordHash } }),
        prisma_1.prisma.passwordResetToken.update({ where: { id: rec.id }, data: { usedAt: new Date() } })
    ]);
    return res.json({ ok: true });
});
