import { Router } from "express";
import { statisticsController } from "../controllers/statistics.controller.js";
import { validate } from "../middlewares/validate.js";
import { auth } from "../middlewares/auth.js";
import { authorize } from "../middlewares/authorize.js";
import { reservationStatsSchema } from "../validators/statistics.validator.js";

const router = Router();

router.use(auth, authorize("ADMIN"));

router.get("/general", statisticsController.general);
router.get("/reservations", validate(reservationStatsSchema), statisticsController.reservations);

export default router;