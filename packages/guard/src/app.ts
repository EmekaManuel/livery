import express, { type Express } from "express";
import type { Guard } from "./guard.ts";

export function guardApp(guard: Guard, onAnswer?: (code: string, detail: string) => void): Express {
  const app = express();
  app.post("/cosign", express.json({ limit: "8kb" }), async (req, res) => {
    try {
      const answer = await guard.cosign((req.body ?? {}) as Record<string, unknown>);
      if (answer.ok) {
        onAnswer?.("CO-SIGNED", "");
        return void res.json({ signature: answer.signature });
      }
      onAnswer?.(answer.code, answer.detail);
      res.status(403).json({ error: answer.code, detail: answer.detail });
    } catch (error) {
      console.error("livery guard: could not check the payment", error);
      res.status(503).json({ error: "UNAVAILABLE" });
    }
  });
  return app;
}
