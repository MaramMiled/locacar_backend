import { Router } from "express";
import { vehicleController } from "../controllers/vehicle.controller.js";
import { validate } from "../middlewares/validate.js";
import { auth } from "../middlewares/auth.js";
import { authorize } from "../middlewares/authorize.js";
import {
  listVehiclesSchema,
  vehicleIdSchema,
  createVehicleSchema,
  replaceVehicleSchema,
  patchVehicleSchema,
} from "../validators/vehicle.validator.js";

const router = Router();

router.use(auth);

router.get("/", validate(listVehiclesSchema), vehicleController.list);
router.get("/:id", validate(vehicleIdSchema), vehicleController.getById);

router.post("/", authorize("ADMIN", "AGENT"), validate(createVehicleSchema), vehicleController.create);
router.put("/:id", authorize("ADMIN", "AGENT"), validate(replaceVehicleSchema), vehicleController.update);
router.patch("/:id", authorize("ADMIN", "AGENT"), validate(patchVehicleSchema), vehicleController.update);

router.delete("/:id", authorize("ADMIN"), validate(vehicleIdSchema), vehicleController.remove);

export default router;