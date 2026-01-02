import { Router } from "express";
import multer from "multer";
import { z } from "zod";
import xss from "xss";
import { prisma } from "../lib/prisma";
import { env } from "../config/env";
import { ensureBucket } from "../lib/minio";
import { uploadBufferToMinio } from "../services/minioService";
import { isFullAccessDepartment, requireAuth, type AuthedRequest } from "../middleware/auth";

export const complaintsRouter = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 10 }
});

function toStatus(s: string) {
  if (s === "Pending") return "PENDING";
  if (s === "In Progress") return "IN_PROGRESS";
  if (s === "Solved") return "SOLVED";
  return undefined;
}

complaintsRouter.get("/", requireAuth, async (req: AuthedRequest, res) => {
  const q = z
    .object({
      startDate: z.string().optional(),
      endDate: z.string().optional(),
      status: z.string().optional(),
      department: z.string().optional(),
      search: z.string().optional(),
      page: z.coerce.number().optional(),
      pageSize: z.coerce.number().optional()
    })
    .parse(req.query);

  const page = Math.max(1, q.page || 1);
  const pageSize = Math.min(1000, Math.max(1, q.pageSize || 10));

  const where: any = {};

  if (q.startDate) where.complaintDate = { ...(where.complaintDate || {}), gte: new Date(q.startDate) };
  if (q.endDate) where.complaintDate = { ...(where.complaintDate || {}), lte: new Date(q.endDate) };
  if (q.status) {
    const mapped = toStatus(q.status);
    if (mapped) where.status = mapped;
  }
  if (q.department) where.targetDepartment = q.department;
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
  } else {
    const dept = (req.user?.department || "").trim();
    if (!isFullAccessDepartment(dept)) {
      where.targetDepartment = dept;
    }
  }

  const [total, list] = await Promise.all([
    prisma.complaint.count({ where }),
    prisma.complaint.findMany({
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
    responses: Object.fromEntries(
      c.responses.map((r) => [
        r.department,
        { text: r.text, department: r.department, respondedAt: r.respondedAt.toISOString() }
      ])
    ),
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

complaintsRouter.post("/", requireAuth, upload.array("files"), async (req: AuthedRequest, res) => {
  const bodySchema = z.object({
    title: z.string().min(5).max(200),
    description: z.string().min(10).max(5000),
    date: z.string().min(1),
    targetDepartment: z.string().min(1).max(200),
    lodge: z.string().optional(),
    company: z.string().optional(),
    attachments: z
      .array(
        z.object({
          name: z.string().min(1),
          type: z.string().optional(),
          size: z.number().optional(),
          dataUrl: z.string().optional()
        })
      )
      .optional()
  });

  const parsed = bodySchema.safeParse(req.body);
  const body = parsed.success ? parsed.data : bodySchema.parse(req.body);

  if (!req.user) return res.status(401).json({ error: "Unauthorized" });
  if (req.user.role !== "STAFF") return res.status(403).json({ error: "Forbidden" });

  const lodge = req.user.lodge || body.lodge || "";
  const company = req.user.company || body.company || "";
  if (!lodge || !company) return res.status(400).json({ error: "ValidationError", message: "lodge and company required" });

  await ensureBucket();

  const files = (req.files || []) as Express.Multer.File[];
  const base64Items = Array.isArray(body.attachments) ? body.attachments : [];

  const uploadMetas: { fileName: string; mimeType: string; size: number; objectKey: string; url: string }[] = [];

  for (const f of files) {
    const objectKey = `complaints/${Date.now()}_${Math.random().toString(36).slice(2, 10)}_${f.originalname}`;
    const url = await uploadBufferToMinio(objectKey, f.buffer, f.mimetype);
    uploadMetas.push({ fileName: f.originalname, mimeType: f.mimetype, size: f.size, objectKey, url });
  }

  for (const att of base64Items) {
    if (!att.dataUrl) continue;
    const match = att.dataUrl.match(/^data:(.+?);base64,(.*)$/);
    if (!match) continue;
    const mimeType = match[1] || "application/octet-stream";
    const buf = Buffer.from(match[2], "base64");
    const objectKey = `complaints/${Date.now()}_${Math.random().toString(36).slice(2, 10)}_${att.name}`;
    const url = await uploadBufferToMinio(objectKey, buf, mimeType);
    uploadMetas.push({ fileName: att.name, mimeType, size: buf.length, objectKey, url });
  }

  const complaint = await prisma.complaint.create({
    data: {
      title: xss(body.title),
      description: xss(body.description),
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

complaintsRouter.patch("/:id", requireAuth, async (req: AuthedRequest, res) => {
  if (!req.user) return res.status(401).json({ error: "Unauthorized" });
  if (req.user.role !== "STAFF") return res.status(403).json({ error: "Forbidden" });

  const body = z
    .object({
      title: z.string().min(5).max(200).optional(),
      description: z.string().min(10).max(5000).optional(),
      date: z.string().optional(),
      targetDepartment: z.string().min(1).max(200).optional()
    })
    .parse(req.body);

  const existing = await prisma.complaint.findUnique({ where: { id: req.params.id }, include: { responses: true } });
  if (!existing) return res.status(404).json({ error: "NotFound" });

  if (existing.status === "SOLVED") return res.status(400).json({ error: "NotEditable" });
  if (existing.lodge !== (req.user.lodge || "") || existing.company !== (req.user.company || "")) {
    return res.status(403).json({ error: "Forbidden" });
  }

  const updated = await prisma.complaint.update({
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

complaintsRouter.delete("/:id", requireAuth, async (req: AuthedRequest, res) => {
  if (!req.user) return res.status(401).json({ error: "Unauthorized" });

  const existing = await prisma.complaint.findUnique({
    where: { id: req.params.id },
    include: { responses: true }
  });
  if (!existing) return res.status(404).json({ error: "NotFound" });

  const dept = (req.user.department || "").trim();
  if (req.user.role !== "HR" || dept !== "HR department") {
    return res.status(403).json({ error: "Forbidden" });
  }

  await prisma.complaint.delete({ where: { id: existing.id } });
  return res.json({ ok: true });
});

complaintsRouter.post("/:id/seen", requireAuth, async (req: AuthedRequest, res) => {
  if (!req.user) return res.status(401).json({ error: "Unauthorized" });

  const complaint = await prisma.complaint.findUnique({ where: { id: req.params.id } });
  if (!complaint) return res.status(404).json({ error: "NotFound" });

  if (req.user.role === "STAFF") {
    if (complaint.lodge !== (req.user.lodge || "") || complaint.company !== (req.user.company || "")) {
      return res.status(403).json({ error: "Forbidden" });
    }
    const updated = await prisma.complaint.update({
      where: { id: complaint.id },
      data: { lodgeSeenAt: new Date() }
    });
    return res.json({ ok: true, lodgeSeenAt: updated.lodgeSeenAt?.toISOString() || null });
  }

  const dept = req.user.department || "";
  if (!isFullAccessDepartment(dept) && complaint.targetDepartment !== dept) {
    return res.status(403).json({ error: "Forbidden" });
  }

  const updated = await prisma.complaint.update({
    where: { id: complaint.id },
    data: { departmentSeenAt: new Date() }
  });
  return res.json({ ok: true, departmentSeenAt: updated.departmentSeenAt?.toISOString() || null });
});

complaintsRouter.patch("/:id/status", requireAuth, async (req: AuthedRequest, res) => {
  if (!req.user) return res.status(401).json({ error: "Unauthorized" });
  if (req.user.role !== "HR") return res.status(403).json({ error: "Forbidden" });

  const body = z
    .object({
      status: z.enum(["Pending", "In Progress", "Solved"])
    })
    .parse(req.body);

  const complaint = await prisma.complaint.findUnique({ where: { id: req.params.id } });
  if (!complaint) return res.status(404).json({ error: "NotFound" });

  const dept = req.user.department || "";
  if (!isFullAccessDepartment(dept) && complaint.targetDepartment !== dept) {
    return res.status(403).json({ error: "Forbidden" });
  }

  const mapped = toStatus(body.status);
  if (!mapped) return res.status(400).json({ error: "ValidationError", message: "Invalid status" });

  const updated = await prisma.complaint.update({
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

complaintsRouter.post("/:id/responses", requireAuth, async (req: AuthedRequest, res) => {
  if (!req.user) return res.status(401).json({ error: "Unauthorized" });
  if (req.user.role !== "HR") return res.status(403).json({ error: "Forbidden" });

  const body = z.object({ text: z.string().min(1).max(5000) }).parse(req.body);

  const complaint = await prisma.complaint.findUnique({ where: { id: req.params.id } });
  if (!complaint) return res.status(404).json({ error: "NotFound" });

  const dept = (req.user.department || "HR department").trim() || "HR department";

  await prisma.$transaction(async (tx) => {
    await tx.complaintResponse.upsert({
      where: { complaintId_department: { complaintId: complaint.id, department: dept } },
      create: {
        complaintId: complaint.id,
        responderId: req.user!.id,
        department: dept,
        text: xss(body.text),
        respondedAt: new Date()
      },
      update: {
        responderId: req.user!.id,
        text: xss(body.text),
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
