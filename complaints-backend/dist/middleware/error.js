"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.errorHandler = errorHandler;
const zod_1 = require("zod");
const logger_1 = require("../lib/logger");
function errorHandler(err, _req, res, _next) {
    if (err instanceof zod_1.ZodError) {
        return res.status(400).json({ error: "ValidationError", details: err.flatten() });
    }
    if (err instanceof Error) {
        logger_1.logger.error({ err }, "request_error");
        if (process.env.NODE_ENV === "production") {
            return res.status(500).json({ error: "InternalServerError" });
        }
        return res.status(500).json({ error: "InternalServerError", message: err.message });
    }
    logger_1.logger.error({ err }, "unknown_error");
    return res.status(500).json({ error: "InternalServerError" });
}
