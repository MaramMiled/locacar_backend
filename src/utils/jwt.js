import jwt from "jsonwebtoken";
import { env } from "../config/env.js";

export function signAccessToken(user) {
  return jwt.sign({ role: user.role }, env.jwtAccessSecret, {
    subject: String(user.id),
    expiresIn: env.accessTokenExpiresIn,
  });
}

// returns { sub, role, iat, exp } or throws if invalid/expired
export function verifyAccessToken(token) {
  return jwt.verify(token, env.jwtAccessSecret, { algorithms: ["HS256"] });
}