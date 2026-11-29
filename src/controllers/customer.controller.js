import { customerService } from "../services/customer.service.js";

export const customerController = {
  async list(req, res) {
    const data = await customerService.list();
    res.status(200).json({ data });
  },

  async me(req, res) {
    const data = await customerService.getMine(req.user);
    res.status(200).json({ data });
  },

  async getById(req, res) {
    const data = await customerService.getById(req.user, req.validated.params.id);
    res.status(200).json({ data });
  },

  async create(req, res) {
    const data = await customerService.create(req.user, req.body);
    res.status(201).json({ data });
  },

  async update(req, res) {
    const data = await customerService.update(req.user, req.validated.params.id, req.body);
    res.status(200).json({ data });
  },

  async remove(req, res) {
    await customerService.remove(req.validated.params.id);
    res.status(204).send();
  },
};