import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { logger } from "../lib/logger";

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ZodError) {
    return res.status(400).json({ error: "ValidationError", details: err.flatten() });
  }

  if (err instanceof Error) {
    logger.error({ err }, "request_error");
    if (process.env.NODE_ENV === "production") {
      return res.status(500).json({ error: "InternalServerError" });
    }
    return res.status(500).json({ error: "InternalServerError", message: err.message });
  }

  logger.error({ err }, "unknown_error");
  return res.status(500).json({ error: "InternalServerError" });
}
