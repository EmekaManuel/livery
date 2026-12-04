import { Router } from "express";
import type { Anchorer } from "./anchor.ts";
import type { ReceiptStore } from "./receipts.ts";

const LOOPBACK = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);

/** Operator routes. Only direct connections from this machine are answered. */
export function adminRoutes(options: { receipts: ReceiptStore; anchorer?: Anchorer }) {
  const router = Router();
  router.use((req, res, next) => {
    if (LOOPBACK.has(req.socket.remoteAddress ?? "") && !req.get("x-forwarded-for") && !req.get("forwarded")) return next();
    res.status(403).json({ error: "LOCAL_ONLY" });
  });
  router.get("/receipts", (_req, res) => void res.json(options.receipts.recent()));
  router.get("/receipts/:id/proof", (req, res) => {
    const proof = options.receipts.proof(Number(req.params.id));
    if (!proof) return void res.status(404).json({ error: "NOT_ANCHORED" });
    res.json(proof);
  });
  router.post("/anchor", async (_req, res) => {
    if (!options.anchorer) return void res.status(501).json({ error: "NO_LEDGER" });
    try {
      res.json({ batch: await options.anchorer.anchorNow() });
    } catch (error) {
      console.error("livery: anchoring failed", error);
      res.status(502).json({ error: "ANCHOR_FAILED" });
    }
  });
  return router;
}
