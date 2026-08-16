import { describe, expect, it } from "vitest";

const consumerKey = process.env.MPESA_CONSUMER_KEY;
const consumerSecret = process.env.MPESA_CONSUMER_SECRET;
const hasCredentials = Boolean(consumerKey && consumerSecret);

describe.runIf(hasCredentials)("M-Pesa credential configuration", () => {
  it("obtains a Daraja OAuth access token without initiating a payment", async () => {
    const authorization = Buffer.from(`${consumerKey}:${consumerSecret}`).toString("base64");
    const response = await fetch("https://sandbox.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials", {
      headers: { Authorization: `Basic ${authorization}` },
    });
    const body = await response.json() as { access_token?: string };

    expect(response.ok).toBe(true);
    expect(body.access_token).toEqual(expect.any(String));
  }, 15_000);
});
