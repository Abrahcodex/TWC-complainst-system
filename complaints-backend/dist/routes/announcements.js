"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.announcementsRouter = void 0;
const express_1 = require("express");
const multer_1 = __importDefault(require("multer"));
const zod_1 = require("zod");
const xss_1 = __importDefault(require("xss"));
const prisma_1 = require("../lib/prisma");
const minio_1 = require("../lib/minio");
const minioService_1 = require("../services/minioService");
const auth_1 = require("../middleware/auth");
exports.announcementsRouter = (0, express_1.Router)();
const upload = (0, multer_1.default)({
    storage: multer_1.default.memoryStorage(),
    limits: { fileSize: 10 * 1024 * 1024, files: 10 }
});
exports.announcementsRouter.get("/", auth_1.requireAuth, async (req, res) => {
    if (!req.user)
        return res.status(401).json({ error: "Unauthorized" });
    const list = await prisma_1.prisma.announcement.findMany({
        orderBy: { date: "desc" },
        include: { recipients: true, attachments: true }
    });
    const userLodge = (req.user.lodge || "").trim().toLowerCase();
    const filtered = req.user.role === "HR"
        ? list
        : list.filter((a) => {
            if (a.recipientsMode === "ALL")
                return true;
            if (!userLodge)
                return false;
            return a.recipients.some((r) => (r.lodge || "").trim().toLowerCase() === userLodge);
        });
    return res.json({
        items: filtered.map((a) => ({
            id: a.id,
            title: a.title,
            message: a.message,
            recipientsMode: a.recipientsMode === "ALL" ? "all" : "selected",
            recipients: a.recipients.map((r) => r.lodge),
            date: a.date.toISOString(),
            createdAt: a.createdAt.toISOString(),
            attachments: a.attachments.map((att) => ({
                id: att.id,
                name: att.fileName,
                type: att.mimeType,
                size: att.size,
                url: att.url || null
            }))
        }))
    });
});
exports.announcementsRouter.post("/", auth_1.requireAuth, auth_1.requireHr, upload.array("files"), async (req, res) => {
    const body = zod_1.z
        .object({
        title: zod_1.z.string().min(1).max(200),
        message: zod_1.z.string().min(1).max(5000),
        date: zod_1.z.string().optional(),
        recipientsMode: zod_1.z.enum(["all", "selected"]).default("all"),
        recipients: zod_1.z
            .preprocess((v) => {
            if (v == null)
                return undefined;
            const raw = Array.isArray(v) ? v : [v];
            const expanded = raw.flatMap((item) => {
                if (typeof item !== "string")
                    return [String(item)];
                const s = item.trim();
                if (!s)
                    return [];
                if (s.startsWith("[")) {
                    try {
                        const parsed = JSON.parse(s);
                        return Array.isArray(parsed) ? parsed.map((x) => String(x)) : [s];
                    }
                    catch {
                        return [s];
                    }
                }
                if (s.includes(","))
                    return s.split(",").map((p) => p.trim());
                return [s];
            });
            const cleaned = expanded.map((x) => String(x).trim()).filter(Boolean);
            return cleaned.length ? cleaned : undefined;
        }, zod_1.z.array(zod_1.z.string().min(1)))
            .optional(),
        attachments: zod_1.z
            .array(zod_1.z.object({
            name: zod_1.z.string().min(1),
            type: zod_1.z.string().optional(),
            size: zod_1.z.number().optional(),
            dataUrl: zod_1.z.string().optional()
        }))
            .optional()
    })
        .superRefine((val, ctx) => {
        if (val.recipientsMode === "selected" && (!val.recipients || val.recipients.length === 0)) {
            ctx.addIssue({ code: zod_1.z.ZodIssueCode.custom, path: ["recipients"], message: "recipients required when recipientsMode is selected" });
        }
    })
        .parse(req.body);
    await (0, minio_1.ensureBucket)();
    const files = (req.files || []);
    const base64Items = Array.isArray(body.attachments) ? body.attachments : [];
    const uploadMetas = [];
    for (const f of files) {
        const objectKey = `announcements/${Date.now()}_${Math.random().toString(36).slice(2, 10)}_${f.originalname}`;
        const url = await (0, minioService_1.uploadBufferToMinio)(objectKey, f.buffer, f.mimetype);
        uploadMetas.push({ fileName: f.originalname, mimeType: f.mimetype, size: f.size, objectKey, url });
    }
    for (const att of base64Items) {
        if (!att.dataUrl)
            continue;
        const match = att.dataUrl.match(/^data:(.+?);base64,(.*)$/);
        if (!match)
            continue;
        const mimeType = match[1] || "application/octet-stream";
        const buf = Buffer.from(match[2], "base64");
        const objectKey = `announcements/${Date.now()}_${Math.random().toString(36).slice(2, 10)}_${att.name}`;
        const url = await (0, minioService_1.uploadBufferToMinio)(objectKey, buf, mimeType);
        uploadMetas.push({ fileName: att.name, mimeType, size: buf.length, objectKey, url });
    }
    const recipientsMode = body.recipientsMode === "all" ? "ALL" : "SELECTED";
    const recipients = recipientsMode === "SELECTED"
        ? Array.from(new Set((body.recipients || [])
            .map((s) => String(s).trim())
            .filter(Boolean)))
        : [];
    const ann = await prisma_1.prisma.announcement.create({
        data: {
            title: (0, xss_1.default)(body.title),
            message: (0, xss_1.default)(body.message),
            recipientsMode,
            date: body.date ? new Date(body.date) : new Date(),
            createdById: req.user.id,
            recipients: {
                create: recipients.map((lodge) => ({ lodge }))
            },
            attachments: {
                create: uploadMetas.map((m) => ({
                    fileName: m.fileName,
                    mimeType: m.mimeType,
                    size: m.size,
                    objectKey: m.objectKey,
                    url: m.url
                }))
            }
        },
        include: { recipients: true, attachments: true }
    });
    return res.status(201).json({ id: ann.id });
});
