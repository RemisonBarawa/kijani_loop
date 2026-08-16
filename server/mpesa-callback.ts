import type { Express } from "express";
import { parseB2cCallback, parseStkCallback } from "./integrations/mpesa";
import { markB2cSettlementManualReview, resolveMpesaB2cResult, resolveMpesaCallback } from "./db";

export function registerMpesaCallback(app: Express) {
  app.post("/api/payments/mpesa/callback", async (req, res) => {
    try {
      const callback = parseStkCallback(req.body);
      await resolveMpesaCallback(callback);
      res.json({ ResultCode: 0, ResultDesc: "Accepted" });
    } catch (error) {
      console.error("[M-Pesa] STK callback processing error", error);
      res.status(400).json({ ResultCode: 1, ResultDesc: "Rejected" });
    }
  });

  app.post("/api/payments/mpesa/b2c/result", async (req, res) => {
    try {
      const callback = parseB2cCallback(req.body);
      await resolveMpesaB2cResult(callback);
      res.json({ ResultCode: 0, ResultDesc: "Accepted" });
    } catch (error) {
      console.error("[M-Pesa] B2C result processing error", error);
      res.status(400).json({ ResultCode: 1, ResultDesc: "Rejected" });
    }
  });

  app.post("/api/payments/mpesa/b2c/timeout", async (req, res) => {
    try {
      const callback = parseB2cCallback(req.body);
      await markB2cSettlementManualReview(callback.originatorConversationId, callback.resultDescription || "M-Pesa B2C callback timed out");
      res.json({ ResultCode: 0, ResultDesc: "Accepted" });
    } catch (error) {
      console.error("[M-Pesa] B2C timeout processing error", error);
      res.status(400).json({ ResultCode: 1, ResultDesc: "Rejected" });
    }
  });
}
