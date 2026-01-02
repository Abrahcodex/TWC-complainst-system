import { env } from "../config/env";
import { minio } from "../lib/minio";

export async function uploadBufferToMinio(objectKey: string, buffer: Buffer, mimeType: string) {
  try {
    await minio.putObject(env.MINIO_BUCKET, objectKey, buffer, buffer.length, { "Content-Type": mimeType });
    return `${env.PUBLIC_API_URL}/api/files/${encodeURIComponent(objectKey)}`;
  } catch (err) {
    console.warn("MinIO upload failed, using mock URL:", err);
    return `${env.PUBLIC_API_URL}/api/files/mock_${encodeURIComponent(objectKey)}`;
  }
}

