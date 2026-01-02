"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const bullmq_1 = require("bullmq");
const redis_1 = require("./lib/redis");
const logger_1 = require("./lib/logger");
const env_1 = require("./config/env");
const nodemailer_1 = __importDefault(require("nodemailer"));
let transporter = null;
function getTransporter() {
    if (transporter)
        return transporter;
    if (!env_1.env.SMTP_HOST)
        return null;
    transporter = nodemailer_1.default.createTransport({
        host: env_1.env.SMTP_HOST,
        port: env_1.env.SMTP_PORT || (env_1.env.SMTP_SECURE ? 465 : 587),
        secure: Boolean(env_1.env.SMTP_SECURE),
        auth: env_1.env.SMTP_USER && env_1.env.SMTP_PASS ? { user: env_1.env.SMTP_USER, pass: env_1.env.SMTP_PASS } : undefined
    });
    return transporter;
}
async function main() {
    const worker = new bullmq_1.Worker("email", async (job) => {
        if (job.name === "password_reset") {
            const email = job.data.email;
            const resetUrl = job.data.resetUrl;
            const tx = getTransporter();
            if (!tx) {
                logger_1.logger.warn({ jobId: job.id, email }, "smtp_not_configured");
                return;
            }
            await tx.sendMail({
                from: env_1.env.SMTP_FROM || env_1.env.SMTP_USER || "no-reply@localhost",
                to: email,
                subject: "Password reset",
                text: `Use this link to reset your password: ${resetUrl}`,
                html: `<p>Use this link to reset your password:</p><p><a href="${resetUrl}">${resetUrl}</a></p>`
            });
            logger_1.logger.info({ jobId: job.id, email }, "password_reset_email_sent");
            return;
        }
        logger_1.logger.info({ name: job.name }, "unknown_email_job");
    }, { connection: redis_1.redis });
    worker.on("failed", (job, err) => {
        logger_1.logger.error({ jobId: job?.id, err }, "job_failed");
    });
}
main().catch((err) => {
    logger_1.logger.error({ err }, "worker_failed");
    process.exit(1);
});
