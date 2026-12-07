import { Router } from "express";
import { reservationController } from "../controllers/reservation.controller.js";
import { validate } from "../middlewares/validate.js";
import { auth } from "../middlewares/auth.js";
import {
  createReservationSchema,
  reservationIdSchema,
  listReservationsSchema,
  recentReservationsSchema,
} from "../validators/reservation.validator.js";
import { authorize } from "../middlewares/authorize.js";

const router = Router();

router.use(auth); 

router.get("/", validate(listReservationsSchema), reservationController.list);
router.get("/recent", validate(recentReservationsSchema), reservationController.recent); 
router.get("/:id", validate(reservationIdSchema), reservationController.getById);
router.post("/", validate(createReservationSchema), reservationController.create);
router.patch("/:id/cancel", validate(reservationIdSchema), reservationController.cancel);

router.patch("/:id/confirm", authorize("ADMIN", "AGENT"), validate(reservationIdSchema), reservationController.confirm);
router.patch("/:id/complete", authorize("ADMIN", "AGENT"), validate(reservationIdSchema), reservationController.complete);

export default router;