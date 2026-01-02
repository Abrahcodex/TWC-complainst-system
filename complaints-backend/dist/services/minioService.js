"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.uploadBufferToMinio = uploadBufferToMinio;
const env_1 = require("../config/env");
const minio_1 = require("../lib/minio");
async function uploadBufferToMinio(objectKey, buffer, mimeType) {
    try {
        await minio_1.minio.putObject(env_1.env.MINIO_BUCKET, objectKey, buffer, buffer.length, { "Content-Type": mimeType });
        return `${env_1.env.PUBLIC_API_URL}/api/files/${encodeURIComponent(objectKey)}`;
    }
    catch (err) {
        console.warn("MinIO upload failed, using mock URL:", err);
        return `${env_1.env.PUBLIC_API_URL}/api/files/mock_${encodeURIComponent(objectKey)}`;
    }
}
