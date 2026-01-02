import { Worker } from "bullmq";
import { redis } from "./lib/redis";
import { logger } from "./lib/logger";
import { env } from "./config/env";
import nodemailer from "nodemailer";

type EmailJob = {
  email: string;
  resetUrl: string;
};

let transporter: nodemailer.Transporter | null = null;

function getTransporter() {
  if (transporter) return transporter;
  if (!env.SMTP_HOST) return null;

  transporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT || (env.SMTP_SECURE ? 465 : 587),
    secure: Boolean(env.SMTP_SECURE),
    auth: env.SMTP_USER && env.SMTP_PASS ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined
  });
  return transporter;
}

async function main() {
  const worker = new Worker<EmailJob>(
    "email",
    async (job) => {
      if (job.name === "password_reset") {
        const email = job.data.email;
        const resetUrl = job.data.resetUrl;

        const tx = getTransporter();
        if (!tx) {
          logger.warn({ jobId: job.id, email }, "smtp_not_configured");
          return;
        }

        await tx.sendMail({
          from: env.SMTP_FROM || env.SMTP_USER || "no-reply@localhost",
          to: email,
          subject: "Password reset",
          text: `Use this link to reset your password: ${resetUrl}`,
          html: `<p>Use this link to reset your password:</p><p><a href="${resetUrl}">${resetUrl}</a></p>`
        });

        logger.info({ jobId: job.id, email }, "password_reset_email_sent");
        return;
      }
      logger.info({ name: job.name }, "unknown_email_job");
    },
    { connection: redis }
  );

  worker.on("failed", (job, err) => {
    logger.error({ jobId: job?.id, err }, "job_failed");
  });
}

main().catch((err) => {
  logger.error({ err }, "worker_failed");
  process.exit(1);
});
