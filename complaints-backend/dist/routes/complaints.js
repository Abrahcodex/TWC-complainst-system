"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.complaintsRouter = void 0;
const express_1 = require("express");
const multer_1 = __importDefault(require("multer"));
const zod_1 = require("zod");
const xss_1 = __importDefault(require("xss"));
const prisma_1 = require("../lib/prisma");
const minio_1 = require("../lib/minio");
const minioService_1 = require("../services/minioService");
const auth_1 = require("../middleware/auth");
exports.complaintsRouter = (0, express_1.Router)();
const upload = (0, multer_1.default)({
    storage: multer_1.default.memoryStorage(),
    limits: { fileSize: 10 * 1024 * 1024, files: 10 }
});
function toStatus(s) {
    if (s === "Pending")
        return "PENDING";
    if (s === "In Progress")
        return "IN_PROGRESS";
    if (s === "Solved")
        return "SOLVED";
    return undefined;
}
exports.complaintsRouter.get("/", auth_1.requireAuth, async (req, res) => {
    const q = zod_1.z
        .object({
        startDate: zod_1.z.string().optional(),
        endDate: zod_1.z.string().optional(),
        status: zod_1.z.string().optional(),
        department: zod_1.z.string().optional(),
        search: zod_1.z.string().optional(),
        page: zod_1.z.coerce.number().optional(),
        pageSize: zod_1.z.coerce.number().optional()
    })
        .parse(req.query);
    const page = Math.max(1, q.page || 1);
    const pageSize = Math.min(1000, Math.max(1, q.pageSize || 10));
    const where = {};
    if (q.startDate)
        where.complaintDate = { ...(where.complaintDate || {}), gte: new Date(q.startDate) };
    if (q.endDate)
        where.complaintDate = { ...(where.complaintDate || {}), lte: new Date(q.endDate) };
    if (q.status) {
        const mapped = toStatus(q.status);
        if (mapped)
            where.status = mapped;
    }
    if (q.department)
        where.targetDepartment = q.department;
    if (q.search) {
        where.OR = [
            { title: { contains: q.search } },
            { description: { contains: q.search } },
            { targetDepartment: { contains: q.search } },
            { lodge: { contains: q.search } },
            { company: { contains: q.search } }
        ];
    }
    if (req.user?.role === "STAFF") {
        where.lodge = req.user.lodge || "";
        where.company = req.user.company || "";
    }
    else {
        const dept = (req.user?.department || "").trim();
        if (!(0, auth_1.isFullAccessDepartment)(dept)) {
            where.targetDepartment = dept;
        }
    }
    const [total, list] = await Promise.all([
        prisma_1.prisma.complaint.count({ where }),
        prisma_1.prisma.complaint.findMany({
            where,
            orderBy: { complaintDate: "desc" },
            skip: (page - 1) * pageSize,
            take: pageSize,
            include: {
                createdBy: { select: { name: true, email: true } },
                responses: { orderBy: { respondedAt: "desc" } },
                attachments: true
            }
        })
    ]);
    const items = list.map((c) => ({
        id: c.id,
        title: c.title,
        description: c.description,
        date: c.complaintDate.toISOString(),
        targetDepartment: c.targetDepartment,
        status: c.status === "PENDING" ? "Pending" : c.status === "IN_PROGRESS" ? "In Progress" : "Solved",
        lodge: c.lodge,
        company: c.company,
        staffName: c.createdBy?.name || "",
        userName: c.createdBy?.name || "",
        responses: Object.fromEntries(c.responses.map((r) => [
            r.department,
            { text: r.text, department: r.department, respondedAt: r.respondedAt.toISOString() }
        ])),
        hrResponse: c.responses.find((r) => r.department === "HR department")?.text || null,
        hrRespondedAt: c.responses.find((r) => r.department === "HR department")?.respondedAt?.toISOString() || null,
        lodgeSeenAt: c.lodgeSeenAt?.toISOString() || null,
        staffSeenAt: c.staffSeenAt?.toISOString() || null,
        departmentSeenAt: c.departmentSeenAt?.toISOString() || null,
        attachments: c.attachments.map((a) => ({
            id: a.id,
            name: a.fileName,
            type: a.mimeType,
            size: a.size,
            url: a.url || null
        }))
    }));
    return res.json({
        page,
        pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
        items
    });
});
exports.complaintsRouter.post("/", auth_1.requireAuth, upload.array("files"), async (req, res) => {
    const bodySchema = zod_1.z.object({
        title: zod_1.z.string().min(5).max(200),
        description: zod_1.z.string().min(10).max(5000),
        date: zod_1.z.string().min(1),
        targetDepartment: zod_1.z.string().min(1).max(200),
        lodge: zod_1.z.string().optional(),
        company: zod_1.z.string().optional(),
        attachments: zod_1.z
            .array(zod_1.z.object({
            name: zod_1.z.string().min(1),
            type: zod_1.z.string().optional(),
            size: zod_1.z.number().optional(),
            dataUrl: zod_1.z.string().optional()
        }))
            .optional()
    });
    const parsed = bodySchema.safeParse(req.body);
    const body = parsed.success ? parsed.data : bodySchema.parse(req.body);
    if (!req.user)
        return res.status(401).json({ error: "Unauthorized" });
    if (req.user.role !== "STAFF")
        return res.status(403).json({ error: "Forbidden" });
    const lodge = req.user.lodge || body.lodge || "";
    const company = req.user.company || body.company || "";
    if (!lodge || !company)
        return res.status(400).json({ error: "ValidationError", message: "lodge and company required" });
    await (0, minio_1.ensureBucket)();
    const files = (req.files || []);
    const base64Items = Array.isArray(body.attachments) ? body.attachments : [];
    const uploadMetas = [];
    for (const f of files) {
        const objectKey = `complaints/${Date.now()}_${Math.random().toString(36).slice(2, 10)}_${f.originalname}`;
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
        const objectKey = `complaints/${Date.now()}_${Math.random().toString(36).slice(2, 10)}_${att.name}`;
        const url = await (0, minioService_1.uploadBufferToMinio)(objectKey, buf, mimeType);
        uploadMetas.push({ fileName: att.name, mimeType, size: buf.length, objectKey, url });
    }
    const complaint = await prisma_1.prisma.complaint.create({
        data: {
            title: (0, xss_1.default)(body.title),
            description: (0, xss_1.default)(body.description),
            complaintDate: new Date(body.date),
            targetDepartment: body.targetDepartment.trim(),
            lodge,
            company,
            createdById: req.user.id,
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
        include: { createdBy: { select: { name: true } }, attachments: true, responses: true }
    });
    return res.status(201).json({
        id: complaint.id,
        title: complaint.title,
        description: complaint.description,
        date: complaint.complaintDate.toISOString(),
        targetDepartment: complaint.targetDepartment,
        status: "Pending",
        lodge: complaint.lodge,
        company: complaint.company,
        staffName: complaint.createdBy.name,
        attachments: complaint.attachments.map((a) => ({ id: a.id, name: a.fileName, type: a.mimeType, size: a.size, url: a.url }))
    });
});
exports.complaintsRouter.patch("/:id", auth_1.requireAuth, async (req, res) => {
    if (!req.user)
        return res.status(401).json({ error: "Unauthorized" });
    if (req.user.role !== "STAFF")
        return res.status(403).json({ error: "Forbidden" });
    const body = zod_1.z
        .object({
        title: zod_1.z.string().min(5).max(200).optional(),
        description: zod_1.z.string().min(10).max(5000).optional(),
        date: zod_1.z.string().optional(),
        targetDepartment: zod_1.z.string().min(1).max(200).optional()
    })
        .parse(req.body);
    const existing = await prisma_1.prisma.complaint.findUnique({ where: { id: req.params.id }, include: { responses: true } });
    if (!existing)
        return res.status(404).json({ error: "NotFound" });
    if (existing.status === "SOLVED")
        return res.status(400).json({ error: "NotEditable" });
    if (existing.lodge !== (req.user.lodge || "") || existing.company !== (req.user.company || "")) {
        return res.status(403).json({ error: "Forbidden" });
    }
    const updated = await prisma_1.prisma.complaint.update({
        where: { id: existing.id },
        data: {
            title: body.title ?? undefined,
            description: body.description ?? undefined,
            complaintDate: body.date ? new Date(body.date) : undefined,
            targetDepartment: body.targetDepartment ?? undefined
        }
    });
    return res.json({
        id: updated.id,
        title: updated.title,
        description: updated.description,
        date: updated.complaintDate.toISOString(),
        targetDepartment: updated.targetDepartment,
        status: updated.status === "PENDING" ? "Pending" : updated.status === "IN_PROGRESS" ? "In Progress" : "Solved"
    });
});
exports.complaintsRouter.delete("/:id", auth_1.requireAuth, async (req, res) => {
    if (!req.user)
        return res.status(401).json({ error: "Unauthorized" });
    const existing = await prisma_1.prisma.complaint.findUnique({
        where: { id: req.params.id },
        include: { responses: true }
    });
    if (!existing)
        return res.status(404).json({ error: "NotFound" });
    const dept = (req.user.department || "").trim();
    if (req.user.role !== "HR" || dept !== "HR department") {
        return res.status(403).json({ error: "Forbidden" });
    }
    await prisma_1.prisma.complaint.delete({ where: { id: existing.id } });
    return res.json({ ok: true });
});
exports.complaintsRouter.post("/:id/seen", auth_1.requireAuth, async (req, res) => {
    if (!req.user)
        return res.status(401).json({ error: "Unauthorized" });
    const complaint = await prisma_1.prisma.complaint.findUnique({ where: { id: req.params.id } });
    if (!complaint)
        return res.status(404).json({ error: "NotFound" });
    if (req.user.role === "STAFF") {
        if (complaint.lodge !== (req.user.lodge || "") || complaint.company !== (req.user.company || "")) {
            return res.status(403).json({ error: "Forbidden" });
        }
        const updated = await prisma_1.prisma.complaint.update({
            where: { id: complaint.id },
            data: { lodgeSeenAt: new Date() }
        });
        return res.json({ ok: true, lodgeSeenAt: updated.lodgeSeenAt?.toISOString() || null });
    }
    const dept = req.user.department || "";
    if (!(0, auth_1.isFullAccessDepartment)(dept) && complaint.targetDepartment !== dept) {
        return res.status(403).json({ error: "Forbidden" });
    }
    const updated = await prisma_1.prisma.complaint.update({
        where: { id: complaint.id },
        data: { departmentSeenAt: new Date() }
    });
    return res.json({ ok: true, departmentSeenAt: updated.departmentSeenAt?.toISOString() || null });
});
exports.complaintsRouter.patch("/:id/status", auth_1.requireAuth, async (req, res) => {
    if (!req.user)
        return res.status(401).json({ error: "Unauthorized" });
    if (req.user.role !== "HR")
        return res.status(403).json({ error: "Forbidden" });
    const body = zod_1.z
        .object({
        status: zod_1.z.enum(["Pending", "In Progress", "Solved"])
    })
        .parse(req.body);
    const complaint = await prisma_1.prisma.complaint.findUnique({ where: { id: req.params.id } });
    if (!complaint)
        return res.status(404).json({ error: "NotFound" });
    const dept = req.user.department || "";
    if (!(0, auth_1.isFullAccessDepartment)(dept) && complaint.targetDepartment !== dept) {
        return res.status(403).json({ error: "Forbidden" });
    }
    const mapped = toStatus(body.status);
    if (!mapped)
        return res.status(400).json({ error: "ValidationError", message: "Invalid status" });
    const updated = await prisma_1.prisma.complaint.update({
        where: { id: complaint.id },
        data: {
            status: mapped,
            resolvedAt: mapped === "SOLVED" ? new Date() : null
        }
    });
    return res.json({
        ok: true,
        status: updated.status === "PENDING" ? "Pending" : updated.status === "IN_PROGRESS" ? "In Progress" : "Solved"
    });
});
exports.complaintsRouter.post("/:id/responses", auth_1.requireAuth, async (req, res) => {
    if (!req.user)
        return res.status(401).json({ error: "Unauthorized" });
    if (req.user.role !== "HR")
        return res.status(403).json({ error: "Forbidden" });
    const body = zod_1.z.object({ text: zod_1.z.string().min(1).max(5000) }).parse(req.body);
    const complaint = await prisma_1.prisma.complaint.findUnique({ where: { id: req.params.id } });
    if (!complaint)
        return res.status(404).json({ error: "NotFound" });
    const dept = (req.user.department || "HR department").trim() || "HR department";
    await prisma_1.prisma.$transaction(async (tx) => {
        await tx.complaintResponse.upsert({
            where: { complaintId_department: { complaintId: complaint.id, department: dept } },
            create: {
                complaintId: complaint.id,
                responderId: req.user.id,
                department: dept,
                text: (0, xss_1.default)(body.text),
                respondedAt: new Date()
            },
            update: {
                responderId: req.user.id,
                text: (0, xss_1.default)(body.text),
                respondedAt: new Date()
            }
        });
        await tx.complaint.update({
            where: { id: complaint.id },
            data: {
                status: "SOLVED",
                resolvedAt: new Date()
            }
        });
    });
    return res.json({ ok: true });
});
