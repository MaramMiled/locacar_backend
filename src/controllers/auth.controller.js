import { authService } from "../services/auth.service.js";
import {
  REFRESH_COOKIE_NAME,
  setRefreshCookie,
  clearRefreshCookie,
} from "../utils/refresh-token.js";

export const authController = {
  async register(req, res) {
    const user = await authService.register(req.body);
    res.status(201).json({ user });
  },

  async login(req, res) {
    const { user, accessToken, refreshToken } = await authService.login(req.body);
    setRefreshCookie(res, refreshToken);
    res.status(200).json({ accessToken, user });
  },

  async refresh(req, res) {
    const { accessToken, refreshToken } = await authService.refresh(
      req.cookies?.[REFRESH_COOKIE_NAME]
    );
    setRefreshCookie(res, refreshToken);
    res.status(200).json({ accessToken });
  },

  async logout(req, res) {
    await authService.logout(req.cookies?.[REFRESH_COOKIE_NAME]);
    clearRefreshCookie(res);
    res.status(204).send();
  },

  async logoutAll(req, res) {
    await authService.logoutAll(req.user.id);
    clearRefreshCookie(res);
    res.status(204).send();
  },

  async me(req, res) {
    const user = await authService.me(req.user.id);
    res.status(200).json({ user });
  },
};