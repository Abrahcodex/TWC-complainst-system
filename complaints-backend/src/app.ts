import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import pinoHttp from "pino-http";
import rateLimit from "express-rate-limit";
import { apiRouter } from "./routes";
import { env } from "./config/env";
import { errorHandler } from "./middleware/error";
import { logger } from "./lib/logger";

export function createApp() {
  const app = express();

  app.disable("x-powered-by");
  app.use(pinoHttp({ logger }));
  app.use(
    cors({
      origin: env.FRONTEND_ORIGIN,
      credentials: true
    })
  );
  app.use(helmet());
  app.use(cookieParser());
  app.use(express.json({ limit: "5mb" }));
  app.use(express.urlencoded({ extended: true }));

  // Global 5-second delay for all requests to demonstrate loading animations
  app.use(async (_req, _res, next) => {
    await new Promise((resolve) => setTimeout(resolve, 5000));
    next();
  });

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 50,
    standardHeaders: true,
    legacyHeaders: false
  });
  const authSensitiveLimiter = rateLimit({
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

  app.use("/api", apiRouter);

  app.use(errorHandler);

  return app;
}
