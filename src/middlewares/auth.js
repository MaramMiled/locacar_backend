import { AppError } from "../utils/app-error.js";
import { verifyAccessToken } from "../utils/jwt.js";

export function auth(req, res, next) {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    return next(new AppError(401, "Authentication required"));
  }
  try {
    const payload = verifyAccessToken(header.slice(7));
    req.user = { id: Number(payload.sub), role: payload.role };
    next();
  } catch {
    next(new AppError(401, "Invalid or expired token"));
  }
}