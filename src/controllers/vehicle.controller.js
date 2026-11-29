import { vehicleService } from "../services/vehicle.service.js";

export const vehicleController = {
  async list(req, res) {
    const result = await vehicleService.list(req.validated.query);
    res.status(200).json(result); // already { data, pagination }
  },

  async getById(req, res) {
    const data = await vehicleService.getById(req.validated.params.id);
    res.status(200).json({ data });
  },

  async create(req, res) {
    const data = await vehicleService.create(req.body);
    res.status(201).json({ data });
  },

  async update(req, res) {
    const data = await vehicleService.update(req.validated.params.id, req.body);
    res.status(200).json({ data });
  },

  async remove(req, res) {
    await vehicleService.remove(req.validated.params.id);
    res.status(204).send();
  },
};