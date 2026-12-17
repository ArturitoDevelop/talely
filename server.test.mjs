import assert from "node:assert/strict";
import { Readable } from "node:stream";
import { test } from "node:test";
import { createTalelyServer } from "./server.mjs";

const secret = "test_secret_0123456789_0123456789";

async function request(server, { method = "POST", path = "/telegram/webhook", token = secret, body = {}, headers = {} } = {}) {
  const data = JSON.stringify(body);
  const req = Readable.from([Buffer.from(data)]);
  req.method = method;
  req.url = path;
  req.headers = {
    host: "talely-illustrations.onrender.com",
    "content-type": "application/json",
    "content-length": String(Buffer.byteLength(data)),
    ...(token ? { "x-telegram-bot-api-secret-token": token } : {}),
    ...headers,
  };
  req.socket = { remoteAddress: "192.0.2.1" };
  return new Promise((resolve) => {
    const res = {
      headers: {},
      setHeader(name, value) { this.headers[name] = value; },
      writeHead(status, headers) { this.status = status; Object.assign(this.headers, headers); },
      end(value = "") { resolve({ status: this.status, headers: this.headers,
        body: JSON.parse(value || "{}") }); },
    };
    server.emit("request", req, res);
  });
}

test("Telegram /start returns the configured Mini App URL without a stored bot token", async () => {
  const server = createTalelyServer({ telegramWebhookSecret: secret, telegramAppUrl: "https://talely.ru/" });
  try {
    const response = await request(server, { body: {
      update_id: 1, message: { text: "/start", chat: { id: 123, type: "private" } },
    } });
    assert.equal(response.status, 200);
    assert.equal(response.body.method, "sendMessage");
    assert.equal(response.body.chat_id, 123);
    assert.equal(response.body.reply_markup.inline_keyboard[0][0].web_app.url,
      "https://talely.ru/");
  } finally { server.close(); }
});

test("generation API accepts only the configured site origins during domain migration", async () => {
  const server = createTalelyServer({ accessCode: "test-access-code-123456",
    frontendOrigin: "https://arturitodevelop.github.io, https://talely.ru" });
  try {
    for (const origin of ["https://arturitodevelop.github.io", "https://talely.ru"]) {
      const response = await request(server, { method: "GET", path: "/api/books",
        headers: { origin } });
      assert.equal(response.status, 200);
      assert.equal(response.body.requiresAccess, true);
      assert.equal(response.headers["Access-Control-Allow-Origin"], origin);
    }
    const response = await request(server, { method: "POST", path: "/api/books",
      headers: { origin: "https://talely.ru.evil.example" } });
    assert.equal(response.status, 403);
  } finally { server.close(); }
});

test("a book is delivered only after a valid story and all five illustrations", async () => {
  const access = "test-access-code-123456";
  const words = "Однажды лисёнок нашёл карту и вместе с друзьями отправился по лесной тропинке к старому дубу";
  const makeBook = count => ({
    title: "Лисёнок и дуб", pages: Array.from({ length: 5 }, (_, i) => ({
      text: Array(count).fill(words).join(" "), scene: `Лисёнок у дуба, сцена ${i + 1}`,
    })),
    moral: "Друзья помогают друг другу каждый день.",
    question: "Как ты помог бы своим друзьям сегодня?",
    activity: "Нарисуйте вместе карту лесной тропинки.",
  });
  const jpeg = Buffer.from([255, 216, 255, 1, 2, 255, 217]).toString("base64");
  let textCalls = 0;
  let imageCalls = 0;
  let releaseFirstImage;
  const firstImageGate = new Promise(resolve => { releaseFirstImage = resolve; });
  const requestImage = async (url) => {
    if (url.endsWith("/responses")) {
      textCalls++;
      return new Response(JSON.stringify({ status: "completed", output: [{ content: [{
        type: "output_text", text: JSON.stringify(makeBook(textCalls === 1 ? 1 : 4)),
      }] }] }), { status: 200 });
    }
    imageCalls++;
    if (imageCalls === 1) await firstImageGate;
    return new Response(JSON.stringify({ data: [{ b64_json: jpeg }] }), { status: 200 });
  };
  const server = createTalelyServer({ apiKey: "test", accessCode: access,
    frontendOrigin: "https://arturitodevelop.github.io", requestImage });
  const headers = { origin: "https://arturitodevelop.github.io", "x-talely-access": access };
  try {
    const service = await request(server, { method: "GET", path: "/api/books", headers });
    const id = "a".repeat(32);
    const started = await request(server, { path: "/api/books", headers, body: {
      requestId: id, instance: service.body.instance,
      settings: { hero: "fox", heroName: "", customHero: "", world: "forest", customWorld: "",
        genre: "adventure", lesson: "help", customTheme: "" },
    } });
    assert.equal(started.status, 202);
    let drawing;
    for (let i = 0; i < 30; i++) {
      drawing = await request(server, { method: "GET", path: `/api/books/${id}`, headers });
      if (imageCalls === 1) break;
      await new Promise(resolve => setTimeout(resolve, 1));
    }
    assert.equal(drawing.status, 202);
    assert.equal(drawing.body.stage, "art");
    assert.equal(drawing.body.illustrations, 0);
    releaseFirstImage();
    let finished;
    for (let i = 0; i < 30; i++) {
      finished = await request(server, { method: "GET", path: `/api/books/${id}`, headers });
      if (finished.status === 200) break;
      await new Promise(resolve => setTimeout(resolve, 1));
    }
    assert.equal(finished.status, 200);
    assert.equal(finished.body.book.paragraphs.length, 5);
    assert.equal(finished.body.images.length, 5);
    assert.equal(textCalls, 2);
    assert.equal(imageCalls, 5);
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
