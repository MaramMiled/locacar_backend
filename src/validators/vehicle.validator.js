import { z } from "zod";
import { idParam } from "./common.validator.js";

const currentYear = new Date().getFullYear();

const baseFields = {
  brand: z.string().trim().min(2).max(50),
  model: z.string().trim().min(1).max(50),
  licensePlate: z.string().trim().toUpperCase().min(4).max(20),
  category: z.enum(["ECONOMY", "COMPACT", "SUV", "LUXURY"]),
  dailyPrice: z.number().positive("Daily price must be strictly positive").max(100000),
  year: z.number().int().min(1990).max(currentYear + 1),
  agencyId: z.number().int().positive(),
};

// creation / PUT: isAvailable defaults to true
const fullBody = z.object({ ...baseFields, isAvailable: z.boolean().default(true) });

// PATCH: everything optional, but at least one field
const partialBody = z
  .object({ ...baseFields, isAvailable: z.boolean() })
  .partial()
  .refine((data) => Object.keys(data).length > 0, "At least one field is required");

export const vehicleIdSchema = z.object({ params: idParam });
export const createVehicleSchema = z.object({ body: fullBody });
export const replaceVehicleSchema = z.object({ params: idParam, body: fullBody });
export const patchVehicleSchema = z.object({ params: idParam, body: partialBody });

export const listVehiclesSchema = z.object({
  query: z.object({
    brand: z.string().trim().min(1).optional(),
    category: z.enum(["ECONOMY", "COMPACT", "SUV", "LUXURY"]).optional(),
    maxPrice: z.coerce.number().positive().optional(),
    available: z.enum(["true", "false"]).transform((v) => v === "true").optional(),
    sortBy: z.enum(["brand", "dailyPrice", "year"]).default("brand"),
    order: z.enum(["asc", "desc"]).default("asc"),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
  }),
});