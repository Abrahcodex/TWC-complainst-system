"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.apiRouter = void 0;
const express_1 = require("express");
const auth_1 = require("./auth");
const complaints_1 = require("./complaints");
const announcements_1 = require("./announcements");
const auth_2 = require("../middleware/auth");
const env_1 = require("../config/env");
const minio_1 = require("../lib/minio");
exports.apiRouter = (0, express_1.Router)();
exports.apiRouter.get("/health", (_req, res) => res.json({ ok: true }));
exports.apiRouter.get("/files/:objectKey", auth_2.requireAuth, async (req, res) => {
    const raw = req.params.objectKey || "";
    const objectKey = decodeURIComponent(raw);
    if (objectKey.startsWith("mock_")) {
        res.setHeader("Content-Type", "text/plain");
        return res.send("hello attachment");
    }
    if (!objectKey || objectKey.includes("\u0000") || objectKey.startsWith("/") || objectKey.includes("..")) {
        return res.status(400).json({ error: "InvalidObjectKey" });
    }
    const stat = await minio_1.minio.statObject(env_1.env.MINIO_BUCKET, objectKey).catch(() => null);
    if (!stat)
        return res.status(404).json({ error: "NotFound" });
    if (typeof stat.size === "number")
        res.setHeader("Content-Length", String(stat.size));
    const contentType = stat.contentType ||
        stat.metaData?.["content-type"] ||
        stat.metaData?.["Content-Type"] ||
        "application/octet-stream";
    res.setHeader("Content-Type", contentType);
    const stream = await minio_1.minio.getObject(env_1.env.MINIO_BUCKET, objectKey);
    stream.on("error", () => {
        if (!res.headersSent)
            res.status(404).json({ error: "NotFound" });
        else
            res.end();
    });
    stream.pipe(res);
});
exports.apiRouter.use("/auth", auth_1.authRouter);
exports.apiRouter.use("/complaints", complaints_1.complaintsRouter);
exports.apiRouter.use("/announcements", announcements_1.announcementsRouter);
