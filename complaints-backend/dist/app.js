"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createApp = createApp;
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const helmet_1 = __importDefault(require("helmet"));
const cookie_parser_1 = __importDefault(require("cookie-parser"));
const pino_http_1 = __importDefault(require("pino-http"));
const express_rate_limit_1 = __importDefault(require("express-rate-limit"));
const routes_1 = require("./routes");
const env_1 = require("./config/env");
const error_1 = require("./middleware/error");
const logger_1 = require("./lib/logger");
function createApp() {
    const app = (0, express_1.default)();
    app.disable("x-powered-by");
    app.use((0, pino_http_1.default)({ logger: logger_1.logger }));
    app.use((0, cors_1.default)({
        origin: env_1.env.FRONTEND_ORIGIN,
        credentials: true
    }));
    app.use((0, helmet_1.default)());
    app.use((0, cookie_parser_1.default)());
    app.use(express_1.default.json({ limit: "5mb" }));
    app.use(express_1.default.urlencoded({ extended: true }));
    const authLimiter = (0, express_rate_limit_1.default)({
        windowMs: 15 * 60 * 1000,
        limit: 50,
        standardHeaders: true,
        legacyHeaders: false
    });
    const authSensitiveLimiter = (0, express_rate_limit_1.default)({
        windowMs: 15 * 60 * 1000,
        limit: 10,
        standardHeaders: true,
        legacyHeaders: false
    });
    app.use("/api/auth/login", authSensitiveLimiter);
    app.use("/api/auth/signup", authSensitiveLimiter);
    app.use("/api/auth/forgot-password", authSensitiveLimiter);
    app.use("/api/auth/reset-password", authSensitiveLimiter);
    app.use("/api/auth", authLimiter);
    app.use("/api", routes_1.apiRouter);
    app.use(error_1.errorHandler);
    return app;
}
