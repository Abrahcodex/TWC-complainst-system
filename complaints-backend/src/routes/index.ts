import { Router } from "express";
import { authRouter } from "./auth";
import { complaintsRouter } from "./complaints";
import { announcementsRouter } from "./announcements";
import { requireAuth, type AuthedRequest } from "../middleware/auth";
import { env } from "../config/env";
import { minio } from "../lib/minio";

export const apiRouter = Router();

apiRouter.get("/health", (_req, res) => res.json({ ok: true }));
apiRouter.get("/files/:objectKey", requireAuth, async (req: AuthedRequest, res) => {
  const raw = req.params.objectKey || "";
  const objectKey = decodeURIComponent(raw);

  if (objectKey.startsWith("mock_")) {
    res.setHeader("Content-Type", "text/plain");
    return res.send("hello attachment");
  }

  if (!objectKey || objectKey.includes("\u0000") || objectKey.startsWith("/") || objectKey.includes("..")) {
    return res.status(400).json({ error: "InvalidObjectKey" });
  }

  const stat = await minio.statObject(env.MINIO_BUCKET, objectKey).catch(() => null);
  if (!stat) return res.status(404).json({ error: "NotFound" });

  if (typeof (stat as any).size === "number") res.setHeader("Content-Length", String((stat as any).size));
  const contentType =
    (stat as any).contentType ||
    (stat as any).metaData?.["content-type"] ||
    (stat as any).metaData?.["Content-Type"] ||
    "application/octet-stream";
  res.setHeader("Content-Type", contentType);

  const stream = await minio.getObject(env.MINIO_BUCKET, objectKey);
  stream.on("error", () => {
    if (!res.headersSent) res.status(404).json({ error: "NotFound" });
    else res.end();
  });
  stream.pipe(res);
});
apiRouter.use("/auth", authRouter);
apiRouter.use("/complaints", complaintsRouter);
apiRouter.use("/announcements", announcementsRouter);
