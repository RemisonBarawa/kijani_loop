import type { Express } from "express";
import { parseB2CResult, parseStkCallback } from "./integrations/mpesa";
import { resolveB2CPayout, resolveMpesaCallback } from "./db";

export function registerMpesaCallback(app: Express) {
  app.post("/api/payments/mpesa/callback", async (req, res) => {
    try {
      const callback = parseStkCallback(req.body);
      await resolveMpesaCallback(callback);
      res.json({ ResultCode: 0, ResultDesc: "Accepted" });
    } catch (error) {
      console.error("[M-Pesa] Callback processing error", error);
      res.status(400).json({ ResultCode: 1, ResultDesc: "Rejected" });
    }
  });
  app.post("/api/payments/mpesa/b2c/result", async (req, res) => {
    try {
      const result = parseB2CResult(req.body);
      await resolveB2CPayout(result);
      res.json({ ResultCode: 0, ResultDesc: "Accepted" });
    } catch (error) {
      console.error("[M-Pesa] B2C result processing error", error);
      res.status(400).json({ ResultCode: 1, ResultDesc: "Rejected" });
    }
  });
  app.post("/api/payments/mpesa/b2c/timeout", async (req, res) => {
    try {
      const conversationId = String((req.body as any)?.Result?.ConversationID ?? "");
      if (conversationId) await resolveB2CPayout({ conversationId, resultCode: 1, resultDescription: "M-Pesa B2C request timed out" });
      res.json({ ResultCode: 0, ResultDesc: "Accepted" });
    } catch (error) {
      console.error("[M-Pesa] B2C timeout processing error", error);
      res.status(400).json({ ResultCode: 1, ResultDesc: "Rejected" });
    }
  });
}
