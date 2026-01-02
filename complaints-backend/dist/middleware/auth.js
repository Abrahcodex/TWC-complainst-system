"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.requireAuth = requireAuth;
exports.requireHr = requireHr;
exports.isFullAccessDepartment = isFullAccessDepartment;
const auth_1 = require("../lib/auth");
const prisma_1 = require("../lib/prisma");
async function requireAuth(req, res, next) {
    const token = req.cookies?.auth_token || "";
    if (!token)
        return res.status(401).json({ error: "Unauthorized" });
    try {
        const payload = (0, auth_1.verifyAuthToken)(token);
        const user = await prisma_1.prisma.user.findUnique({ where: { id: payload.sub } });
        if (!user)
            return res.status(401).json({ error: "Unauthorized" });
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
    }
    catch {
        return res.status(401).json({ error: "Unauthorized" });
    }
}
function requireHr(req, res, next) {
    if (!req.user)
        return res.status(401).json({ error: "Unauthorized" });
    if (req.user.role !== "HR")
        return res.status(403).json({ error: "Forbidden" });
    return next();
}
function isFullAccessDepartment(dept) {
    const d = (dept || "").trim();
    return d === "HR department" || d === "Director 1" || d === "Director 2" || d === "Director 3";
}
