import { reservationService } from "../services/reservation.service.js";

export const reservationController = {
  async create(req, res) {
    const data = await reservationService.create(req.user, req.body);
    res.status(201).json({ data });
  },

  async list(req, res) {
    const data = await reservationService.list(req.user, req.validated.query);
    res.status(200).json({ data });
  },

  async recent(req, res) {
    const data = await reservationService.recent(req.user, req.validated.query);
    res.status(200).json({ data });
  },

  async getById(req, res) {
    const data = await reservationService.getById(req.user, req.validated.params.id);
    res.status(200).json({ data });
  },

    async cancel(req, res) {
    const data = await reservationService.cancel(req.user, req.validated.params.id);
    res.status(200).json({ data });
  },

  async confirm(req, res) {
    const data = await reservationService.confirm(req.user, req.validated.params.id);
    res.status(200).json({ data });
  },

  async complete(req, res) {
    const data = await reservationService.complete(req.user, req.validated.params.id);
    res.status(200).json({ data });
  },
};