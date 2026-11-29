import { z } from "zod";
import { idParam } from "./common.validator.js";

// "2026-12-10" → Date at midnight UTC
const dateOnly = z.iso
  .date()
  .transform((value) => new Date(`${value}T00:00:00.000Z`));

export const createReservationSchema = z.object({
  body: z
    .object({
      vehicleId: z.number().int().positive(),
      startDate: dateOnly,
      endDate: dateOnly,
      customerId: z.number().int().positive().optional(),
    })
    .refine((data) => data.startDate < data.endDate, {
      message: "startDate must be before endDate",
      path: ["endDate"],
    }),
});

export const reservationIdSchema = z.object({ params: idParam });

export const listReservationsSchema = z.object({
  query: z.object({
    customerId: z.coerce.number().int().positive().optional(),
    vehicleId: z.coerce.number().int().positive().optional(),
    status: z.enum(["PENDING", "CONFIRMED", "CANCELLED", "COMPLETED"]).optional(),
  }),
});

export const recentReservationsSchema = z.object({
  query: z.object({
    limit: z.coerce.number().int().min(1).max(50).default(5),
  }),
});