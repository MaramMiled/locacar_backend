import jwt from "jsonwebtoken";
import { env } from "../config/env.js";

export const REFRESH_COOKIE_NAME = "refreshToken";

const cookieOptions = {
  httpOnly: true, // JavaScript in the browser cannot read it (protects against XSS)
  secure: env.nodeEnv === "production", // HTTPS only in production
  sameSite: "strict",
  path: "/api/auth", // the browser only sends it to auth routes
};

export function signRefreshToken({ userId, tokenId }) {
  return jwt.sign({}, env.jwtRefreshSecret, {
    subject: String(userId),
    jwtid: String(tokenId),
    expiresIn: `${env.refreshTokenDays}d`,
  });
}

export function verifyRefreshToken(token) {
  return jwt.verify(token, env.jwtRefreshSecret, { algorithms: ["HS256"] });
}

export function setRefreshCookie(res, token) {
  res.cookie(REFRESH_COOKIE_NAME, token, {
    ...cookieOptions,
    maxAge: env.refreshTokenDays * 24 * 60 * 60 * 1000,
  });
}

export function clearRefreshCookie(res) {
  res.clearCookie(REFRESH_COOKIE_NAME, cookieOptions);
}