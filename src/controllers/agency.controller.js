import { agencyService } from "../services/agency.service.js";

export const agencyController = {
  async list(req, res) {
    const data = await agencyService.list(req.validated.query);
    res.status(200).json({ data });
  },

  async getById(req, res) {
    const data = await agencyService.getById(req.validated.params.id);
    res.status(200).json({ data });
  },

  async create(req, res) {
    const data = await agencyService.create(req.body);
    res.status(201).json({ data });
  },

  async update(req, res) {
    const data = await agencyService.update(req.validated.params.id, req.body);
    res.status(200).json({ data });
  },

  async remove(req, res) {
    await agencyService.remove(req.validated.params.id);
    res.status(204).send();
  },
};