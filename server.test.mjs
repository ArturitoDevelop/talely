import assert from "node:assert/strict";
import { Readable } from "node:stream";
import { test } from "node:test";
import { createTalelyServer } from "./server.mjs";

const secret = "test_secret_0123456789_0123456789";

async function request(server, { method = "POST", path = "/telegram/webhook", token = secret, body = {} } = {}) {
  const data = JSON.stringify(body);
  const req = Readable.from([Buffer.from(data)]);
  req.method = method;
  req.url = path;
  req.headers = {
    host: "talely-illustrations.onrender.com",
    "content-type": "application/json",
    "content-length": String(Buffer.byteLength(data)),
    ...(token ? { "x-telegram-bot-api-secret-token": token } : {}),
  };
  req.socket = { remoteAddress: "192.0.2.1" };
  return new Promise((resolve) => {
    const res = {
      headers: {},
      setHeader(name, value) { this.headers[name] = value; },
      writeHead(status, headers) { this.status = status; Object.assign(this.headers, headers); },
      end(value = "") { resolve({ status: this.status, body: JSON.parse(value || "{}") }); },
    };
    server.emit("request", req, res);
  });
}

test("Telegram /start returns a Mini App button without a stored bot token", async () => {
  const server = createTalelyServer({ telegramWebhookSecret: secret });
  try {
    const response = await request(server, { body: {
      update_id: 1, message: { text: "/start", chat: { id: 123, type: "private" } },
    } });
    assert.equal(response.status, 200);
    assert.equal(response.body.method, "sendMessage");
    assert.equal(response.body.chat_id, 123);
    assert.equal(response.body.reply_markup.inline_keyboard[0][0].web_app.url,
      "https://arturitodevelop.github.io/talely/");
  } finally { server.close(); }
});

test("Telegram webhook rejects a wrong secret", async () => {
  const server = createTalelyServer({ telegramWebhookSecret: secret });
  try {
    const response = await request(server, { token: "wrong", body: {
      message: { text: "/start", chat: { id: 123, type: "private" } },
    } });
    assert.equal(response.status, 403);
  } finally { server.close(); }
});

test("Telegram webhook ignores group messages", async () => {
  const server = createTalelyServer({ telegramWebhookSecret: secret });
  try {
    const response = await request(server, { body: {
      message: { text: "/start", chat: { id: -123, type: "group" } },
    } });
    assert.equal(response.status, 200);
    assert.deepEqual(response.body, {});
  } finally { server.close(); }
});
