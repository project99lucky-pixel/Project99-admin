import cors from "cors";
import { Router } from "express";
import {
  createPublicGamesService,
  type PublicGamesService,
} from "../services/public-games.service.js";

/**
 * Read-only endpoints for the player app (no login). Any origin may read them: they carry no cookies
 * and no private data, and the native app sends no Origin at all (the Expo web build does).
 */
export function createPublicRouter(
  service: Pick<PublicGamesService, "getGames"> = createPublicGamesService(),
): Router {
  const router = Router();

  router.use(cors({ origin: "*", methods: ["GET", "OPTIONS"] }));

  // GET /api/public/games: every active game's round in progress + its latest declared results
  router.get("/games", async (_req, res, next) => {
    try {
      const data = await service.getGames();
      res.setHeader("Cache-Control", "no-store");
      res.status(200).json({ success: true, message: "Games loaded.", data });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
