import { z } from "zod";
import { idParam } from "./common.validator.js";

const agencyBody = z.object({
  name: z.string().trim().min(2).max(100),
  address: z.string().trim().min(3).max(255),
  city: z.string().trim().min(2).max(100),
  phone: z.string().trim().regex(/^[0-9+\s().-]{6,20}$/, "Invalid phone number"),
  email: z.string().trim().toLowerCase().email(),
});

export const listAgenciesSchema = z.object({
  query: z.object({
    city: z.string().trim().min(1).optional(),
  }),
});

export const agencyIdSchema = z.object({ params: idParam });

export const createAgencySchema = z.object({ body: agencyBody });

// PUT = full replacement: every field is required (same schema as creation)
export const replaceAgencySchema = z.object({ params: idParam, body: agencyBody });

// PATCH = partial update: any subset of fields, but at least one
export const patchAgencySchema = z.object({
  params: idParam,
  body: agencyBody
    .partial()
    .refine((data) => Object.keys(data).length > 0, "At least one field is required"),
});