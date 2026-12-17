const webhookUrl = process.env.TALELY_WEBHOOK_URL?.trim()
  || "https://talely-illustrations.onrender.com/telegram/webhook";
const webhook = new URL(webhookUrl);
if (webhook.protocol !== "https:" || webhook.pathname !== "/telegram/webhook" || webhook.search || webhook.hash) {
  throw new Error("TALELY_WEBHOOK_URL must be an HTTPS URL ending in /telegram/webhook.");
}
const token = process.env.TALELY_TELEGRAM_BOT_TOKEN?.trim();
const secret = process.env.TALELY_TELEGRAM_WEBHOOK_SECRET?.trim();

if (!token || !/^[A-Za-z0-9_-]{32,256}$/.test(secret ?? "")) {
  throw new Error("Set TALELY_TELEGRAM_BOT_TOKEN and TALELY_TELEGRAM_WEBHOOK_SECRET before running this script.");
}

const ready = await fetch(webhookUrl, {
  method: "POST",
  headers: { "Content-Type": "application/json", "X-Telegram-Bot-Api-Secret-Token": secret },
  body: "{}",
  signal: AbortSignal.timeout(90_000),
});
if (!ready.ok) {
  throw new Error(`Talely webhook is not ready (HTTP ${ready.status}). Set the same secret on the server and wait for deployment.`);
}

async function telegram(method, body) {
  const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.ok) {
    throw new Error(`Telegram rejected ${method} (HTTP ${response.status}, code ${result.error_code ?? "unknown"}).`);
  }
  return result.result;
}

await telegram("setWebhook", { url: webhookUrl, secret_token: secret, allowed_updates: ["message"] });
const info = await telegram("getWebhookInfo", {});
if (info.url !== webhookUrl) throw new Error("Telegram returned an unexpected webhook URL.");
console.log(`Webhook connected: ${info.url}`);
console.log("Send /start to @talelybot to test the welcome message.");
