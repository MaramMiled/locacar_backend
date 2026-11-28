import express from "express";
import helmet from "helmet";
import cors from "cors";
import cookieParser from "cookie-parser";
import { env } from "./config/env.js";
import { notFoundHandler, errorHandler } from "./middlewares/errorHandler.js";

const app = express();

app.use(helmet());
app.use(cors({ origin: env.clientOrigin, credentials: true }));
app.use(express.json());
app.use(cookieParser());
app.use(notFoundHandler);
app.use(errorHandler);

app.get("/api/health", (req, res) => {
  res.status(200).json({ status: "ok" });
});

app.listen(env.port, () => {
  console.log(`LocaCar API running on http://localhost:${env.port}`);
});