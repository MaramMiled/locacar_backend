import { env } from "../config/env.js";
import { AppError } from "../utils/app-error.js";
import { hashPassword, verifyPassword } from "../utils/password.js";
import { signAccessToken } from "../utils/jwt.js";
import { signRefreshToken, verifyRefreshToken } from "../utils/refresh-token.js";
import { userRepository } from "../repositories/user.repository.js";
import { refreshTokenRepository } from "../repositories/refresh-token.repository.js";

const sessionExpiry = () =>
  new Date(Date.now() + env.refreshTokenDays * 24 * 60 * 60 * 1000);

const issueTokens = (user, session) => ({
  accessToken: signAccessToken(user),
  refreshToken: signRefreshToken({ userId: user.id, tokenId: session.id }),
});

export const authService = {
  async register({ name, email, password }) {
    const existing = await userRepository.findByEmail(email);
    if (existing) throw new AppError(409, "Email already in use");

    const hashed = await hashPassword(password);
    // the role is hard-coded: a public registration is always CLIENT
    return userRepository.create({ name, email, password: hashed, role: "CLIENT" });
  },

  async login({ email, password }) {
    const user = await userRepository.findByEmail(email);
    const valid = user && (await verifyPassword(user.password, password));
    // same message whether the email or the password is wrong
    if (!valid) throw new AppError(401, "Invalid email or password");

    const session = await refreshTokenRepository.create(user.id, sessionExpiry());
    const { password: _omit, ...publicUser } = user;
    return { user: publicUser, ...issueTokens(user, session) };
  },

  async refresh(token) {
    if (!token) throw new AppError(401, "Missing refresh token");

    const payload = verifyRefreshToken(token); // invalid/expired → 401 via errorHandler
    const sessionId = Number(payload.jti);
    const userId = Number(payload.sub);

    const session = await refreshTokenRepository.findById(sessionId);
    if (!session || session.revokedAt || session.expiresAt < new Date()) {
      throw new AppError(401, "Session expired or revoked");
    }

    const user = await userRepository.findById(userId);
    if (!user) throw new AppError(401, "User no longer exists");

    const newSession = await refreshTokenRepository.rotate(sessionId, userId, sessionExpiry());
    if (!newSession) throw new AppError(401, "Session expired or revoked");

    return issueTokens(user, newSession);
  },

  async logout(token) {
    if (!token) return;
    try {
      const payload = verifyRefreshToken(token);
      await refreshTokenRepository.revoke(Number(payload.jti));
    } catch {
      // token already invalid: nothing to revoke, logout still succeeds
    }
  },

  logoutAll: (userId) => refreshTokenRepository.revokeAllForUser(userId),

  async me(userId) {
    const user = await userRepository.findById(userId);
    if (!user) throw new AppError(404, "User not found");
    return user;
  },
};