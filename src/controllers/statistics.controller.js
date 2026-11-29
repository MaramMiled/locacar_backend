import { statisticsService } from "../services/statistics.service.js";

export const statisticsController = {
  async general(req, res) {
    const data = await statisticsService.general();
    res.status(200).json({ data });
  },

  async reservations(req, res) {
    const data = await statisticsService.reservations(req.validated.query);
    res.status(200).json({ data });
  },
};