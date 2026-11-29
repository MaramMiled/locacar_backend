import { Router } from "express";
import { agencyController } from "../controllers/agency.controller.js";
import { validate } from "../middlewares/validate.js";
import { auth } from "../middlewares/auth.js";
import { authorize } from "../middlewares/authorize.js";
import {
  listAgenciesSchema,
  agencyIdSchema,
  createAgencySchema,
  replaceAgencySchema,
  patchAgencySchema,
} from "../validators/agency.validator.js";

const router = Router();

router.use(auth); // every agency route requires a logged-in user

// read: ADMIN, AGENT, CLIENT (any authenticated user)
router.get("/", validate(listAgenciesSchema), agencyController.list);
router.get("/:id", validate(agencyIdSchema), agencyController.getById);

// write: ADMIN only
router.post("/", authorize("ADMIN"), validate(createAgencySchema), agencyController.create);
router.put("/:id", authorize("ADMIN"), validate(replaceAgencySchema), agencyController.update);
router.patch("/:id", authorize("ADMIN"), validate(patchAgencySchema), agencyController.update);
router.delete("/:id", authorize("ADMIN"), validate(agencyIdSchema), agencyController.remove);

export default router;