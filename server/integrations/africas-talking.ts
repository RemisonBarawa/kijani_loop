const SMS_URL = "https://api.africastalking.com/version1/messaging";

function getConfig() {
  const username = process.env.AFRICASTALKING_USERNAME;
  const apiKey = process.env.AFRICASTALKING_API_KEY;
  if (!username || !apiKey) throw new Error("Africa's Talking SMS credentials are not configured");
  return { username, apiKey };
}

export async function sendVerificationSms(phone: string, code: string) {
  const { username, apiKey } = getConfig();
  const body = new URLSearchParams({ username, to: phone, message: `Kijani Loop verification code: ${code}. It expires in 10 minutes.` });
  const response = await fetch(SMS_URL, { method: "POST", headers: { apiKey, "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" }, body });
  if (!response.ok) throw new Error(`SMS delivery failed (${response.status}): ${await response.text()}`);
  return response.json();
}
