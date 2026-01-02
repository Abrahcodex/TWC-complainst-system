"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const app_1 = require("./app");
const env_1 = require("./config/env");
const logger_1 = require("./lib/logger");
const prisma_1 = require("./lib/prisma");
const minio_1 = require("./lib/minio");
async function main() {
    await (0, minio_1.ensureBucket)();
    try {
        await prisma_1.prisma.$executeRaw `
      UPDATE User
      SET staffLodgeKey = CONCAT(TRIM(company), '::', TRIM(lodge))
      WHERE role = 'STAFF'
        AND staffLodgeKey IS NULL
        AND company IS NOT NULL
        AND lodge IS NOT NULL
    `;
    }
    catch (err) {
        logger_1.logger.warn({ err }, "staff_lodge_key_backfill_failed");
    }
    const app = (0, app_1.createApp)();
    app.listen(env_1.env.PORT, () => {
        logger_1.logger.info({ port: env_1.env.PORT }, "api_listening");
    });
}
main().catch((err) => {
    logger_1.logger.error({ err }, "startup_failed");
    process.exit(1);
});
