import { createApp } from "./app";
import { env } from "./config/env";
import { logger } from "./lib/logger";
import { prisma } from "./lib/prisma";
import { ensureBucket } from "./lib/minio";

async function main() {
  await ensureBucket();

  try {
    await prisma.$executeRaw`
      UPDATE User
      SET staffLodgeKey = CONCAT(TRIM(company), '::', TRIM(lodge))
      WHERE role = 'STAFF'
        AND staffLodgeKey IS NULL
        AND company IS NOT NULL
        AND lodge IS NOT NULL
    `;
  } catch (err) {
    logger.warn({ err }, "staff_lodge_key_backfill_failed");
  }

  const app = createApp();
  app.listen(env.PORT, () => {
    logger.info({ port: env.PORT }, "api_listening");
  });
}

main().catch((err) => {
  logger.error({ err }, "startup_failed");
  process.exit(1);
});
