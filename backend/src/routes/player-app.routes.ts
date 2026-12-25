import cors from "cors";
import express, { Router, type Request, type Response } from "express";
import rateLimit from "express-rate-limit";
import {
  createPlayerAppService,
  type PlayerAppService,
} from "../services/player-app.service.js";
import {
  cancelBetsSchema,
  cashOutSchema,
  creditRequestSchema,
  placeBetSchema,
  playerLoginSchema,
} from "../validators/player-app.validator.js";

const bearer = (req: Request) =>
  /^Bearer (\S+)$/.exec(req.headers.authorization ?? "")?.[1] ?? null;

const refuse = (res: Response, status: number, message: string) => {
  res.status(status).json({ success: false, message });
};

/**
 * The player app's signed-in endpoints. The app sends its token in the Authorization header, never a
 * cookie, so any origin is allowed (the Expo web build has one; the phone app doesn't).
 */
export function createPlayerAppRouter(
  service: PlayerAppService = createPlayerAppService(),
): Router {
  const router = Router();
  router.use(
    cors({
      origin: "*",
      methods: ["GET", "POST", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization"],
    }),
  );
  router.use(express.json({ limit: "4kb" }));
  router.use((_req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    next();
  });

  const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    skipSuccessfulRequests: true,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
      success: false,
      message: "Too many tries. Wait 15 minutes and try again.",
    },
  });

  router.post("/login", loginLimiter, async (req, res) => {
    const parsed = playerLoginSchema.safeParse(req.body);
    if (!parsed.success) {
      refuse(res, 400, parsed.error.issues[0]?.message ?? "Invalid request");
      return;
    }
    const r = await service.login(parsed.data.playerId, parsed.data.password);
    if (!r.ok) {
      refuse(res, r.status, r.message);
      return;
    }
    res.json({
      success: true,
      message: "Signed in.",
      data: { token: r.token, account: r.account },
    });
  });

  router.use(async (req, res, next) => {
    const token = bearer(req);
    const playerId = token ? await service.authenticate(token) : null;
    if (!playerId) {
      refuse(res, 401, "Please sign in again");
      return;
    }
    res.locals["playerId"] = playerId;
    next();
  });

  router.post("/logout", async (req, res) => {
    await service.logout(bearer(req) as string);
    res.json({ success: true, message: "Signed out." });
  });

  // GET /api/player/me: wallet + the latest bets, open ones included
  router.get("/me", async (_req, res) => {
    const data = await service.getAccount(res.locals["playerId"] as string);
    if (!data) {
      refuse(res, 404, "Player not found");
      return;
    }
    res.json({ success: true, message: "Account loaded.", data });
  });

  // GET /api/player/months: what was bet and paid back, month by month, over every settled bet
  router.get("/months", async (_req, res) => {
    const months = await service.listMonths(res.locals["playerId"] as string);
    res.json({ success: true, message: "Months loaded.", data: { months } });
  });

  router.post("/bets", async (req, res) => {
    const parsed = placeBetSchema.safeParse(req.body);
    if (!parsed.success) {
      refuse(res, 400, parsed.error.issues[0]?.message ?? "Invalid bet");
      return;
    }
    const r = await service.placeBet(
      res.locals["playerId"] as string,
      parsed.data,
    );
    if (!r.ok) {
      refuse(res, r.status, r.message);
      return;
    }
    res.json({
      success: true,
      message: "Bet placed.",
      data: { balanceInr: r.balanceInr },
    });
  });

  // Taking bets back, while betting on their round is still open
  router.post("/bets/cancel", async (req, res) => {
    const parsed = cancelBetsSchema.safeParse(req.body);
    if (!parsed.success) {
      refuse(res, 400, parsed.error.issues[0]?.message ?? "Invalid bet");
      return;
    }
    const r = await service.cancelBets(
      res.locals["playerId"] as string,
      parsed.data.ids,
    );
    if (!r.ok) {
      refuse(res, r.status, r.message);
      return;
    }
    res.json({
      success: true,
      message: "Bet cancelled.",
      data: { balanceInr: r.balanceInr },
    });
  });

  // Asking the admin for more in the wallet
  const creditRequestLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    keyGenerator: (_req, res) => res.locals["playerId"] as string,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
      success: false,
      message: "Too many requests. Wait a few minutes and try again.",
    },
  });

  router.get("/credit-requests", async (_req, res) => {
    const requests = await service.listCreditRequests(
      res.locals["playerId"] as string,
    );
    res.json({ success: true, message: "Requests loaded.", data: { requests } });
  });

  router.post("/credit-requests", creditRequestLimiter, async (req, res) => {
    const parsed = creditRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      refuse(res, 400, parsed.error.issues[0]?.message ?? "Invalid amount");
      return;
    }
    const r = await service.requestCredit(
      res.locals["playerId"] as string,
      parsed.data.amountInr,
    );
    if (!r.ok) {
      refuse(res, r.status, r.message);
      return;
    }
    res.status(201).json({ success: true, message: "Request sent.", data: {} });
  });

  router.post("/credit-requests/cancel", async (_req, res) => {
    const r = await service.cancelCreditRequest(
      res.locals["playerId"] as string,
    );
    if (!r.ok) {
      refuse(res, r.status, r.message);
      return;
    }
    res.json({ success: true, message: "Request cancelled.", data: {} });
  });

  // Cashing out: a redeem code the player shows the admin, who sees it under Withdrawals
  const cashOutLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    keyGenerator: (_req, res) => res.locals["playerId"] as string,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
      success: false,
      message: "Too many codes. Wait a few minutes and try again.",
    },
  });

  router.get("/cash-outs", async (_req, res) => {
    const cashOuts = await service.listCashOuts(
      res.locals["playerId"] as string,
    );
    res.json({ success: true, message: "Cash-outs loaded.", data: { cashOuts } });
  });

  router.post("/cash-outs", cashOutLimiter, async (req, res) => {
    const parsed = cashOutSchema.safeParse(req.body);
    if (!parsed.success) {
      refuse(res, 400, parsed.error.issues[0]?.message ?? "Invalid amount");
      return;
    }
    const r = await service.requestCashOut(
      res.locals["playerId"] as string,
      parsed.data.amountInr,
    );
    if (!r.ok) {
      refuse(res, r.status, r.message);
      return;
    }
    res.status(201).json({ success: true, message: "Code ready.", data: {} });
  });

  router.post("/cash-outs/cancel", async (_req, res) => {
    const r = await service.cancelCashOut(res.locals["playerId"] as string);
    if (!r.ok) {
      refuse(res, r.status, r.message);
      return;
    }
    res.json({ success: true, message: "Code cancelled.", data: {} });
  });

  return router;
}
