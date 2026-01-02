import type { NextFunction, Request, Response } from "express";
import { verifyAuthToken } from "../lib/auth";
import { prisma } from "../lib/prisma";

export type AuthedRequest = Request & {
  user?: {
    id: string;
    role: "STAFF" | "HR";
    department: string | null;
    lodge: string | null;
    company: string | null;
    name: string;
    email: string;
  };
};

export async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const token = req.cookies?.auth_token || "";
  if (!token) return res.status(401).json({ error: "Unauthorized" });

  try {
    const payload = verifyAuthToken(token);
    const user = await prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user) return res.status(401).json({ error: "Unauthorized" });

    req.user = {
      id: user.id,
      role: user.role,
      department: user.department ? user.department.trim() : null,
      lodge: user.lodge ? user.lodge.trim() : null,
      company: user.company ? user.company.trim() : null,
      name: user.name,
      email: user.email
    };
    return next();
  } catch {
    return res.status(401).json({ error: "Unauthorized" });
  }
}

export function requireHr(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.user) return res.status(401).json({ error: "Unauthorized" });
  if (req.user.role !== "HR") return res.status(403).json({ error: "Forbidden" });
  return next();
}

export function isFullAccessDepartment(dept: string | null | undefined) {
  const d = (dept || "").trim();
  return d === "HR department" || d === "Director 1" || d === "Director 2" || d === "Director 3";
}
