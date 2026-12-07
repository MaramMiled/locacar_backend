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

router.use(auth); 

router.get("/", validate(listAgenciesSchema), agencyController.list);
router.get("/:id", validate(agencyIdSchema), agencyController.getById);

router.post("/", authorize("ADMIN"), validate(createAgencySchema), agencyController.create);
router.put("/:id", authorize("ADMIN"), validate(replaceAgencySchema), agencyController.update);
router.patch("/:id", authorize("ADMIN"), validate(patchAgencySchema), agencyController.update);
router.delete("/:id", authorize("ADMIN"), validate(agencyIdSchema), agencyController.remove);

export default router;