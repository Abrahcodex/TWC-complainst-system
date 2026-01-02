import { Client } from "minio";
import { env } from "../config/env";

export const minio = new Client({
  endPoint: env.MINIO_ENDPOINT,
  port: env.MINIO_PORT,
  useSSL: env.MINIO_USE_SSL,
  accessKey: env.MINIO_ACCESS_KEY,
  secretKey: env.MINIO_SECRET_KEY
});

export async function ensureBucket() {
  try {
    const exists = await minio.bucketExists(env.MINIO_BUCKET);
    if (!exists) {
      await minio.makeBucket(env.MINIO_BUCKET);
    }
  } catch (err) {
    console.warn("MinIO ensureBucket failed (is MinIO running?):", err);
  }
}

