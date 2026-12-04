import type { Request, Response } from "express";

import { getHealthStatus } from "../services/health.service.js";

/** 200 when the API and its DB are reachable, 503 otherwise. */
export async function getHealthController(_req: Request, res: Response) {
  const health = await getHealthStatus();
  res
    .status(health.status === "ok" ? 200 : 503)
    .set("Cache-Control", "no-store")
    .json(health);
}
