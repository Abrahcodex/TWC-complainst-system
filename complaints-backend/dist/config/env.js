"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.env = void 0;
const dotenv_1 = __importDefault(require("dotenv"));
const zod_1 = require("zod");
dotenv_1.default.config();
const envSchema = zod_1.z.object({
    PORT: zod_1.z.coerce.number().default(4000),
    DATABASE_URL: zod_1.z.string().min(1),
    REDIS_URL: zod_1.z.string().min(1),
    MINIO_ENDPOINT: zod_1.z.string().min(1),
    MINIO_PORT: zod_1.z.coerce.number().default(9000),
    MINIO_USE_SSL: zod_1.z
        .string()
        .default("false")
        .transform((v) => v === "true" || v === "1"),
    MINIO_ACCESS_KEY: zod_1.z.string().min(1),
    MINIO_SECRET_KEY: zod_1.z.string().min(1),
    MINIO_BUCKET: zod_1.z.string().min(1).default("complaints"),
    JWT_SECRET: zod_1.z.string().min(16),
    FRONTEND_ORIGIN: zod_1.z.string().min(1),
    COOKIE_SECURE: zod_1.z
        .string()
        .default("false")
        .transform((v) => v === "true" || v === "1"),
    PUBLIC_API_URL: zod_1.z.string().min(1).default("http://localhost:4000"),
    SMTP_HOST: zod_1.z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? undefined : v), zod_1.z.string().min(1).optional()),
    SMTP_PORT: zod_1.z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? undefined : v), zod_1.z.coerce.number().optional()),
    SMTP_SECURE: zod_1.z
        .string()
        .optional()
        .transform((v) => v === "true" || v === "1"),
    SMTP_USER: zod_1.z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? undefined : v), zod_1.z.string().optional()),
    SMTP_PASS: zod_1.z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? undefined : v), zod_1.z.string().optional()),
    SMTP_FROM: zod_1.z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? undefined : v), zod_1.z.string().optional())
});
exports.env = envSchema.parse(process.env);
