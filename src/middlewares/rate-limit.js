import rateLimit from "express-rate-limit";
import { AppError } from "../utils/app-error.js";

export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, 
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true, 
  handler: (req, res, next) =>
    next(new AppError(429, "Too many login attempts. Try again in 15 minutes.")),
});