import express from "express";
import helmet from "helmet";
import cors from "cors";
import cookieParser from "cookie-parser";
import { env } from "./config/env.js";
import authRoutes from "./routes/auth.routes.js";
import { notFoundHandler, errorHandler } from "./middlewares/errorHandler.js";
import agencyRoutes from "./routes/agency.routes.js";
import vehicleRoutes from "./routes/vehicle.routes.js";
import customerRoutes from "./routes/customer.routes.js";
import reservationRoutes from "./routes/reservation.routes.js";
import statisticsRoutes from "./routes/statistics.routes.js";

const app = express();

app.use(helmet());
app.use(cors({ origin: env.clientOrigin, credentials: true }));
app.use(express.json());
app.use(cookieParser());

app.get("/api/health", (req, res) => {
  res.status(200).json({ status: "ok" });
});

app.use("/api/auth", authRoutes);
app.use("/api/agencies", agencyRoutes);
app.use("/api/vehicles", vehicleRoutes);
app.use("/api/customers", customerRoutes);
app.use("/api/reservations", reservationRoutes);
app.use("/api/statistics", statisticsRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;