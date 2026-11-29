import { z } from "zod";
import { idParam } from "./common.validator.js";

const profileFields = {
  firstName: z.string().trim().min(2).max(50),
  lastName: z.string().trim().min(2).max(50),
  email: z.string().trim().toLowerCase().email(),
  phone: z.string().trim().regex(/^[0-9+\s().-]{6,20}$/, "Invalid phone number"),
  drivingLicense: z.string().trim().toUpperCase().min(5).max(30),
};

export const customerIdSchema = z.object({ params: idParam });

// creation: userId is optional here, the service decides who may use it
export const createCustomerSchema = z.object({
  body: z.object({
    ...profileFields,
    userId: z.number().int().positive().optional(),
  }),
});

// PUT / PATCH: no userId and no role, so they can never be changed
export const replaceCustomerSchema = z.object({
  params: idParam,
  body: z.object(profileFields),
});

export const patchCustomerSchema = z.object({
  params: idParam,
  body: z
    .object(profileFields)
    .partial()
    .refine((data) => Object.keys(data).length > 0, "At least one field is required"),
});