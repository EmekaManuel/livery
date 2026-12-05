import express, { Router } from "express";
import type { Anchorer } from "./anchor.ts";
import { IncidentRefused, type IncidentDesk } from "./incidents.ts";
import type { ReceiptStore } from "./receipts.ts";

const LOOPBACK = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);
/** A web page that points its own domain at this machine still sends that domain here. */
const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]"]);

/** Operator routes. Only direct connections from this machine are answered. */
export function adminRoutes(options: { receipts: ReceiptStore; anchorer?: Anchorer; incidents?: IncidentDesk }): Router {
  const router = Router();
  router.use((req, res, next) => {
    const direct = LOOPBACK.has(req.socket.remoteAddress ?? "") && !req.get("x-forwarded-for") && !req.get("forwarded");
    if (direct && LOCAL_HOSTS.has((req.get("host") ?? "").replace(/:\d+$/, ""))) return next();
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
  router.get("/incidents", (_req, res) => void res.json(options.incidents?.recent() ?? []));
  // Only JSON is read, which a page on another origin cannot send here.
  router.post("/incidents", express.json({ limit: "8kb" }), async (req, res) => {
    if (!options.incidents) return void res.status(501).json({ error: "NO_LEDGER" });
    const { receiptIds, severity, reason } = (req.body ?? {}) as Record<string, unknown>;
    if (!Array.isArray(receiptIds) || !receiptIds.every(Number.isSafeInteger) || typeof severity !== "number" || typeof reason !== "string") {
      return void res.status(400).json({ error: "BAD_REQUEST" });
    }
    try {
      res.json(await options.incidents.file({ receiptIds: receiptIds as number[], severity, reason }));
    } catch (error) {
      if (error instanceof IncidentRefused) return void res.status(400).json({ error: "REFUSED", detail: error.message });
      console.error("livery: could not file the incident", error);
      res.status(502).json({ error: "FILING_FAILED" });
    }
  });
  return router;
}
