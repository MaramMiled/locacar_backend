import { AppError } from "../utils/app-error.js";

export function notFoundHandler(req, res, next) {
  next(new AppError(404, `Route not found: ${req.method} ${req.originalUrl}`));
}

export function errorHandler(err, req, res, next) {
  // our own errors
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      error: { message: err.message, details: err.details },
    });
  }

  // invalid JSON in the request body
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ error: { message: "Invalid JSON body" } });
  }

  // invalid or expired JWT
  if (err.name === "JsonWebTokenError" || err.name === "TokenExpiredError") {
    return res.status(401).json({ error: { message: "Invalid or expired token" } });
  }

  // Prisma known errors
  if (err.code === "P2002") {
    return res.status(409).json({ error: { message: "A record with this value already exists" } });
  }
  if (err.code === "P2025") {
    return res.status(404).json({ error: { message: "Record not found" } });
  }
  if (err.code === "P2003") {
    return res.status(409).json({ error: { message: "Operation blocked by related records" } });
  }

  // anything else: log it, but don't leak details to the client
  console.error(err);
  res.status(500).json({ error: { message: "Internal server error" } });
}