type StkRequest = { phone: string; amountKes: number; accountReference: string; description: string };
type StkResponse = { MerchantRequestID?: string; CheckoutRequestID?: string; ResponseCode?: string; ResponseDescription?: string };
type B2CPayoutRequest = { phone: string; amountKes: number; accountReference: string; remarks: string };
type B2CPayoutResponse = { ConversationID?: string; OriginatorConversationID?: string; ResponseCode?: string; ResponseDescription?: string };
const MPESA_SANDBOX_BASE_URL = "https://sandbox.safaricom.co.ke";

function getMpesaConfig() {
  const consumerKey = process.env.MPESA_CONSUMER_KEY ?? process.env.M_PESA_CONSUMER_KEY;
  const consumerSecret = process.env.MPESA_CONSUMER_SECRET ?? process.env.M_PESA_CONSUMER_SECRET;
  const shortcode = process.env.MPESA_SHORTCODE;
  const passkey = process.env.MPESA_PASSKEY;
  const callbackBaseUrl = process.env.MPESA_CALLBACK_BASE_URL;
  if (!consumerKey || !consumerSecret || !shortcode || !passkey || !callbackBaseUrl) throw new Error("M-Pesa settlement is not fully configured");
  return { consumerKey, consumerSecret, shortcode, passkey, callbackBaseUrl: callbackBaseUrl.replace(/\/$/, "") };
}
function getB2CConfig() {
  const consumerKey = process.env.M_PESA_CONSUMER_KEY ?? process.env.MPESA_CONSUMER_KEY;
  const consumerSecret = process.env.M_PESA_CONSUMER_SECRET ?? process.env.MPESA_CONSUMER_SECRET;
  const shortcode = process.env.M_PESA_B2C_SHORTCODE;
  const initiatorName = process.env.M_PESA_B2C_INITIATOR_NAME;
  const securityCredential = process.env.M_PESA_B2C_SECURITY_CREDENTIAL;
  const callbackBaseUrl = process.env.MPESA_CALLBACK_BASE_URL;
  if (!consumerKey || !consumerSecret || !shortcode || !initiatorName || !securityCredential || !callbackBaseUrl) throw new Error("M-Pesa B2C payout is not fully configured");
  return { consumerKey, consumerSecret, shortcode, initiatorName, securityCredential, callbackBaseUrl: callbackBaseUrl.replace(/\/$/, "") };
}
async function getAccessToken(consumerKey: string, consumerSecret: string, context: string) {
  const authorization = Buffer.from(`${consumerKey}:${consumerSecret}`).toString("base64");
  const response = await fetch(`${MPESA_SANDBOX_BASE_URL}/oauth/v1/generate?grant_type=client_credentials`, { headers: { Authorization: `Basic ${authorization}` } });
  if (!response.ok) throw new Error(`M-Pesa ${context} OAuth failed (${response.status})`);
  const data = await response.json() as { access_token?: string };
  if (!data.access_token) throw new Error(`M-Pesa ${context} OAuth returned no access token`);
  return data.access_token;
}
export async function initiateStkPush(input: StkRequest): Promise<StkResponse> {
  const config = getMpesaConfig(); const accessToken = await getAccessToken(config.consumerKey, config.consumerSecret, "STK"); const timestamp = new Date().toISOString().replace(/[-:TZ.]/g, "").slice(0, 14); const password = Buffer.from(`${config.shortcode}${config.passkey}${timestamp}`).toString("base64");
  const response = await fetch(`${MPESA_SANDBOX_BASE_URL}/mpesa/stkpush/v1/processrequest`, { method: "POST", headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" }, body: JSON.stringify({ BusinessShortCode: config.shortcode, Password: password, Timestamp: timestamp, TransactionType: "CustomerPayBillOnline", Amount: Math.max(1, Math.round(input.amountKes)), PartyA: input.phone.replace(/^\+/, ""), PartyB: config.shortcode, PhoneNumber: input.phone.replace(/^\+/, ""), CallBackURL: `${config.callbackBaseUrl}/api/payments/mpesa/callback`, AccountReference: input.accountReference, TransactionDesc: input.description }) });
  const data = await response.json() as StkResponse & { errorMessage?: string }; if (!response.ok || data.ResponseCode !== "0") throw new Error(data.errorMessage ?? data.ResponseDescription ?? "M-Pesa STK request was rejected"); return data;
}
export async function initiateB2CPayout(input: B2CPayoutRequest): Promise<B2CPayoutResponse> {
  const config = getB2CConfig(); const accessToken = await getAccessToken(config.consumerKey, config.consumerSecret, "B2C");
  const response = await fetch(`${MPESA_SANDBOX_BASE_URL}/mpesa/b2c/v1/paymentrequest`, { method: "POST", headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" }, body: JSON.stringify({ InitiatorName: config.initiatorName, SecurityCredential: config.securityCredential, CommandID: "BusinessPayment", Amount: Math.max(1, Math.round(input.amountKes)), PartyA: config.shortcode, PartyB: input.phone.replace(/^\+/, ""), Remarks: input.remarks, QueueTimeOutURL: `${config.callbackBaseUrl}/api/payments/mpesa/b2c/timeout`, ResultURL: `${config.callbackBaseUrl}/api/payments/mpesa/b2c/result`, Occasion: input.accountReference }) });
  const data = await response.json() as B2CPayoutResponse & { errorMessage?: string }; if (!response.ok || data.ResponseCode !== "0") throw new Error(data.errorMessage ?? data.ResponseDescription ?? "M-Pesa B2C payout was rejected"); return data;
}
export function parseStkCallback(body: unknown) { const callback = (body as any)?.Body?.stkCallback; if (!callback?.CheckoutRequestID) throw new Error("Invalid M-Pesa callback payload"); const fields = new Map<string, unknown>((callback.CallbackMetadata?.Item ?? []).map((item: any) => [item.Name, item.Value])); return { checkoutRequestId: String(callback.CheckoutRequestID), resultCode: Number(callback.ResultCode), resultDescription: String(callback.ResultDesc ?? ""), receipt: fields.get("MpesaReceiptNumber") ? String(fields.get("MpesaReceiptNumber")) : undefined }; }
export function parseB2CResult(body: unknown) { const result = (body as any)?.Result; if (!result?.ConversationID) throw new Error("Invalid M-Pesa B2C result payload"); const receiptItem = result.ResultParameters?.ResultParameter?.find((item: any) => item.Key === "TransactionReceipt"); return { conversationId: String(result.ConversationID), originatorConversationId: result.OriginatorConversationID ? String(result.OriginatorConversationID) : undefined, resultCode: Number(result.ResultCode), resultDescription: String(result.ResultDesc ?? ""), receipt: receiptItem?.Value ? String(receiptItem.Value) : undefined }; }
