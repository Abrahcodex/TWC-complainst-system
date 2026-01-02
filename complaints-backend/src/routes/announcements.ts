import { Router } from "express";
import multer from "multer";
import { z } from "zod";
import xss from "xss";
import { prisma } from "../lib/prisma";
import { ensureBucket } from "../lib/minio";
import { uploadBufferToMinio } from "../services/minioService";
import { requireAuth, requireHr, type AuthedRequest } from "../middleware/auth";

export const announcementsRouter = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 10 }
});

announcementsRouter.get("/", requireAuth, async (req: AuthedRequest, res) => {
  if (!req.user) return res.status(401).json({ error: "Unauthorized" });

  const list = await prisma.announcement.findMany({
    orderBy: { date: "desc" },
    include: { recipients: true, attachments: true }
  });

  const userLodge = (req.user.lodge || "").trim().toLowerCase();
  const filtered =
    req.user.role === "HR"
      ? list
      : list.filter((a: { recipientsMode: string; recipients: any[]; }) => {
          if (a.recipientsMode === "ALL") return true;
          if (!userLodge) return false;
          return a.recipients.some((r) => (r.lodge || "").trim().toLowerCase() === userLodge);
        });

  return res.json({
    items: filtered.map((a: { id: any; title: any; message: any; recipientsMode: string; recipients: { lodge: any; }[]; date: { toISOString: () => any; }; createdAt: { toISOString: () => any; }; attachments: { id: any; fileName: any; mimeType: any; size: any; url: any; }[]; }) => ({
      id: a.id,
      title: a.title,
      message: a.message,
      recipientsMode: a.recipientsMode === "ALL" ? "all" : "selected",
      recipients: a.recipients.map((r: { lodge: any; }) => r.lodge),
      date: a.date.toISOString(),
      createdAt: a.createdAt.toISOString(),
      attachments: a.attachments.map((att: { id: any; fileName: any; mimeType: any; size: any; url: any; }) => ({
        id: att.id,
        name: att.fileName,
        type: att.mimeType,
        size: att.size,
        url: att.url || null
      }))
    }))
  });
});

announcementsRouter.post("/", requireAuth, requireHr, upload.array("files"), async (req: AuthedRequest, res) => {
  const body = z
    .object({
      title: z.string().min(1).max(200),
      message: z.string().min(1).max(5000),
      date: z.string().optional(),
      recipientsMode: z.enum(["all", "selected"]).default("all"),
      recipients: z
        .preprocess((v) => {
          if (v == null) return undefined;
          const raw = Array.isArray(v) ? v : [v];
          const expanded = raw.flatMap((item) => {
            if (typeof item !== "string") return [String(item)];
            const s = item.trim();
            if (!s) return [];
            if (s.startsWith("[")) {
              try {
                const parsed = JSON.parse(s);
                return Array.isArray(parsed) ? parsed.map((x) => String(x)) : [s];
              } catch {
                return [s];
              }
            }
            if (s.includes(",")) return s.split(",").map((p) => p.trim());
            return [s];
          });
          const cleaned = expanded.map((x) => String(x).trim()).filter(Boolean);
          return cleaned.length ? cleaned : undefined;
        }, z.array(z.string().min(1)))
        .optional(),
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
    })
    .superRefine((val, ctx) => {
      if (val.recipientsMode === "selected" && (!val.recipients || val.recipients.length === 0)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["recipients"], message: "recipients required when recipientsMode is selected" });
      }
    })
    .parse(req.body);

  await ensureBucket();

  const files = (req.files || []) as Express.Multer.File[];
  const base64Items = Array.isArray(body.attachments) ? body.attachments : [];

  const uploadMetas: { fileName: string; mimeType: string; size: number; objectKey: string; url: string }[] = [];

  for (const f of files) {
    const objectKey = `announcements/${Date.now()}_${Math.random().toString(36).slice(2, 10)}_${f.originalname}`;
    const url = await uploadBufferToMinio(objectKey, f.buffer, f.mimetype);
    uploadMetas.push({ fileName: f.originalname, mimeType: f.mimetype, size: f.size, objectKey, url });
  }

  for (const att of base64Items) {
    if (!att.dataUrl) continue;
    const match = att.dataUrl.match(/^data:(.+?);base64,(.*)$/);
    if (!match) continue;
    const mimeType = match[1] || "application/octet-stream";
    const buf = Buffer.from(match[2], "base64");
    const objectKey = `announcements/${Date.now()}_${Math.random().toString(36).slice(2, 10)}_${att.name}`;
    const url = await uploadBufferToMinio(objectKey, buf, mimeType);
    uploadMetas.push({ fileName: att.name, mimeType, size: buf.length, objectKey, url });
  }

  const recipientsMode = body.recipientsMode === "all" ? "ALL" : "SELECTED";
  const recipients =
    recipientsMode === "SELECTED"
      ? Array.from(
          new Set(
            (body.recipients || [])
              .map((s) => String(s).trim())
              .filter(Boolean)
          )
        )
      : [];

  const ann = await prisma.announcement.create({
    data: {
      title: xss(body.title),
      message: xss(body.message),
      recipientsMode,
      date: body.date ? new Date(body.date) : new Date(),
      createdById: req.user!.id,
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
