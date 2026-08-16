import crypto from "crypto";

type StkRequest = { phone: string; amountKes: number; accountReference: string; description: string };
type StkResponse = { MerchantRequestID?: string; CheckoutRequestID?: string; ResponseCode?: string; ResponseDescription?: string };
type B2cRequest = { phone: string; amountKes: number; remarks: string; occasion?: string; commandId?: "BusinessPayment" | "SalaryPayment" | "PromotionPayment" };
type B2cResponse = { OriginatorConversationID?: string; ConversationID?: string; ResponseCode?: string; ResponseDescription?: string };

const sandboxBaseUrl = "https://sandbox.safaricom.co.ke";

function getApiBaseUrl() {
  return (process.env.MPESA_API_BASE_URL || sandboxBaseUrl).replace(/\/$/, "");
}

function getSharedConfig() {
  const consumerKey = process.env.MPESA_CONSUMER_KEY;
  const consumerSecret = process.env.MPESA_CONSUMER_SECRET;
  const callbackBaseUrl = process.env.MPESA_CALLBACK_BASE_URL;
  if (!consumerKey || !consumerSecret || !callbackBaseUrl) throw new Error("M-Pesa credentials or callback URL are not fully configured");
  return { consumerKey, consumerSecret, callbackBaseUrl: callbackBaseUrl.replace(/\/$/, "") };
}

function getStkConfig() {
  const shared = getSharedConfig();
  const shortcode = process.env.MPESA_SHORTCODE;
  const passkey = process.env.MPESA_PASSKEY;
  if (!shortcode || !passkey) throw new Error("M-Pesa STK credentials are not fully configured");
  return { ...shared, shortcode, passkey };
}

function getB2cConfig() {
  const shared = getSharedConfig();
  const shortcode = process.env.MPESA_B2C_SHORTCODE || process.env.MPESA_SHORTCODE;
  const initiatorName = process.env.MPESA_B2C_INITIATOR_NAME;
  const securityCredential = process.env.MPESA_B2C_SECURITY_CREDENTIAL;
  if (!shortcode || !initiatorName || !securityCredential) throw new Error("M-Pesa B2C credentials are not fully configured");
  return {
    ...shared,
    shortcode,
    initiatorName,
    securityCredential,
    paymentUrl: process.env.MPESA_B2C_PAYMENT_URL || `${getApiBaseUrl()}/mpesa/b2c/v1/paymentrequest`,
  };
}

async function getAccessToken() {
  const { consumerKey, consumerSecret } = getSharedConfig();
  const authorization = Buffer.from(`${consumerKey}:${consumerSecret}`).toString("base64");
  const response = await fetch(`${getApiBaseUrl()}/oauth/v1/generate?grant_type=client_credentials`, { headers: { Authorization: `Basic ${authorization}` } });
  if (!response.ok) throw new Error(`M-Pesa OAuth failed (${response.status})`);
  const data = await response.json() as { access_token?: string };
  if (!data.access_token) throw new Error("M-Pesa OAuth returned no access token");
  return data.access_token;
}

export function getB2cReadiness() {
  const shortcode = process.env.MPESA_B2C_SHORTCODE || process.env.MPESA_SHORTCODE;
  const configured = Boolean(process.env.MPESA_CONSUMER_KEY && process.env.MPESA_CONSUMER_SECRET && shortcode && process.env.MPESA_CALLBACK_BASE_URL && process.env.MPESA_B2C_INITIATOR_NAME && process.env.MPESA_B2C_SECURITY_CREDENTIAL);
  return { configured, shortcodeSuffix: shortcode ? shortcode.slice(-4) : null, environment: process.env.MPESA_ENVIRONMENT || "sandbox" };
}

export async function initiateStkPush(input: StkRequest): Promise<StkResponse> {
  const config = getStkConfig();
  const accessToken = await getAccessToken();
  const timestamp = new Date().toISOString().replace(/[-:TZ.]/g, "").slice(0, 14);
  const password = Buffer.from(`${config.shortcode}${config.passkey}${timestamp}`).toString("base64");
  const response = await fetch(`${getApiBaseUrl()}/mpesa/stkpush/v1/processrequest`, {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ BusinessShortCode: config.shortcode, Password: password, Timestamp: timestamp, TransactionType: "CustomerPayBillOnline", Amount: Math.max(1, Math.round(input.amountKes)), PartyA: input.phone.replace(/^\+/, ""), PartyB: config.shortcode, PhoneNumber: input.phone.replace(/^\+/, ""), CallBackURL: `${config.callbackBaseUrl}/api/payments/mpesa/callback`, AccountReference: input.accountReference, TransactionDesc: input.description }),
  });
  const data = await response.json() as StkResponse & { errorMessage?: string };
  if (!response.ok || data.ResponseCode !== "0") throw new Error(data.errorMessage ?? data.ResponseDescription ?? "M-Pesa STK request was rejected");
  return data;
}

export async function initiateB2cPayout(input: B2cRequest): Promise<B2cResponse> {
  const config = getB2cConfig();
  const accessToken = await getAccessToken();
  const originatorConversationId = crypto.randomUUID();
  const response = await fetch(config.paymentUrl, {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      OriginatorConversationID: originatorConversationId,
      InitiatorName: config.initiatorName,
      SecurityCredential: config.securityCredential,
      CommandID: input.commandId ?? "BusinessPayment",
      Amount: Math.max(1, Math.round(input.amountKes)),
      PartyA: config.shortcode,
      PartyB: input.phone.replace(/^\+/, ""),
      Remarks: input.remarks.slice(0, 100),
      QueueTimeOutURL: `${config.callbackBaseUrl}/api/payments/mpesa/b2c/timeout`,
      ResultURL: `${config.callbackBaseUrl}/api/payments/mpesa/b2c/result`,
      Occasion: input.occasion?.slice(0, 100) || "Kijani Loop payout",
    }),
  });
  const data = await response.json() as B2cResponse & { errorMessage?: string };
  if (!response.ok || data.ResponseCode !== "0") throw new Error(data.errorMessage ?? data.ResponseDescription ?? "M-Pesa B2C payout was rejected");
  return { ...data, OriginatorConversationID: data.OriginatorConversationID || originatorConversationId };
}

export function parseStkCallback(body: unknown) {
  const callback = (body as any)?.Body?.stkCallback;
  if (!callback?.CheckoutRequestID) throw new Error("Invalid M-Pesa callback payload");
  const fields = new Map<string, unknown>((callback.CallbackMetadata?.Item ?? []).map((item: any) => [item.Name, item.Value]));
  return { checkoutRequestId: String(callback.CheckoutRequestID), resultCode: Number(callback.ResultCode), resultDescription: String(callback.ResultDesc ?? ""), receipt: fields.get("MpesaReceiptNumber") ? String(fields.get("MpesaReceiptNumber")) : undefined };
}

export function parseB2cCallback(body: unknown) {
  const result = (body as any)?.Result ?? (body as any)?.Body?.Result;
  if (!result?.OriginatorConversationID) throw new Error("Invalid M-Pesa B2C callback payload");
  const fields = new Map<string, unknown>((result.ResultParameters?.ResultParameter ?? []).map((item: any) => [item.Key, item.Value]));
  return {
    originatorConversationId: String(result.OriginatorConversationID),
    conversationId: result.ConversationID ? String(result.ConversationID) : undefined,
    resultCode: Number(result.ResultCode),
    resultDescription: String(result.ResultDesc ?? ""),
    receipt: fields.get("TransactionReceipt") ? String(fields.get("TransactionReceipt")) : undefined,
  };
}
