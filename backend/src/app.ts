import cors from "cors";
import express from "express";

import apiRouter from "./routes/index.js";
import { apiFlowLogger } from "./middleware/api-flow.middleware.js";
import { resolveLocale } from "./i18n/locale.js";
import { errorHandler } from "./middleware/error.middleware.js";
import { notFound } from "./middleware/not-found.middleware.js";
import { requestLogger } from "./middleware/request-logger.middleware.js";

const app = express();

app.use(cors());
// Before the body parser, so even a malformed-JSON error is localized.
app.use(resolveLocale);
app.use(express.json());
app.use(apiFlowLogger);
app.use(requestLogger);

app.get("/", (_req, res) => {
  res.json({ message: "Team Nap API" });
});

app.use("/api/v1", apiRouter);

app.use(notFound);
app.use(errorHandler);

export default app;
