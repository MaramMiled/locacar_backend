import { Router } from "express";
import { customerController } from "../controllers/customer.controller.js";
import { validate } from "../middlewares/validate.js";
import { auth } from "../middlewares/auth.js";
import { authorize } from "../middlewares/authorize.js";
import {
  customerIdSchema,
  createCustomerSchema,
  replaceCustomerSchema,
  patchCustomerSchema,
} from "../validators/customer.validator.js";

const router = Router();

router.use(auth);

router.get("/", authorize("ADMIN", "AGENT"), customerController.list);

// /me MUST come before /:id, otherwise Express reads "me" as an id
router.get("/me", authorize("CLIENT"), customerController.me);

// all roles may enter: the service enforces "own profile only" for CLIENT
router.get("/:id", validate(customerIdSchema), customerController.getById);

router.post("/", authorize("ADMIN", "CLIENT"), validate(createCustomerSchema), customerController.create);
router.put("/:id", authorize("ADMIN", "CLIENT"), validate(replaceCustomerSchema), customerController.update);
router.patch("/:id", authorize("ADMIN", "CLIENT"), validate(patchCustomerSchema), customerController.update);

router.delete("/:id", authorize("ADMIN"), validate(customerIdSchema), customerController.remove);

export default router;