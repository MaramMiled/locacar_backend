import rateLimit from "express-rate-limit";
import { AppError } from "../utils/app-error.js";

export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true, // only failed logins count
  handler: (req, res, next) =>
    next(new AppError(429, "Too many login attempts. Try again in 15 minutes.")),
});