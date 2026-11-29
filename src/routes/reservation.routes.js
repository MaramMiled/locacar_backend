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

router.use(auth); // all roles may enter: the service applies the per-role rules

router.get("/", validate(listReservationsSchema), reservationController.list);
router.get("/recent", validate(recentReservationsSchema), reservationController.recent); // before /:id
router.get("/:id", validate(reservationIdSchema), reservationController.getById);
router.post("/", validate(createReservationSchema), reservationController.create);
// all roles may cancel: the service enforces "own reservation only" for CLIENT
router.patch("/:id/cancel", validate(reservationIdSchema), reservationController.cancel);

// back-office operations: ADMIN and AGENT only
router.patch("/:id/confirm", authorize("ADMIN", "AGENT"), validate(reservationIdSchema), reservationController.confirm);
router.patch("/:id/complete", authorize("ADMIN", "AGENT"), validate(reservationIdSchema), reservationController.complete);

export default router;