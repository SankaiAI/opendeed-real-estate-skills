import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { exportHtmlToPdf, findBrowser } from "../scripts/export-pdf.mjs";
import {
  MSG_ITEM_FILE,
  MSG_ITEM_TEXT,
  UPLOAD_MEDIA_FILE,
  aesEcbPaddedSize,
  buildFileItem,
  buildTextItem,
  encryptAes128Ecb,
  sendMessageItem,
  uploadFileAttachment,
} from "../scripts/ilink-api.mjs";
import { inspectStatus, loadAccount, saveAccount } from "../scripts/store.mjs";
import { buildAgentCommand, chunkText } from "../scripts/agent-runner.mjs";
import { extractInboundText, handleInboundMessage } from "../scripts/wechat-bridge.mjs";
import { sendReport } from "../scripts/wechat-send.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const EXAMPLE_HTML = path.resolve(HERE, "../../opendeed-report-artifact/examples/bellevue-1524059007.report.html");

test("AES-128-ECB encryption matches PKCS7 padded size and decrypts cleanly", () => {
  const key = crypto.randomBytes(16);
  for (const len of [0, 1, 15, 16, 17, 1024]) {
    const plain = crypto.randomBytes(len);
    const enc = encryptAes128Ecb(plain, key);
    assert.equal(enc.length, aesEcbPaddedSize(len));
    const dec = crypto.createDecipheriv("aes-128-ecb", key, null);
    assert.deepEqual(Buffer.concat([dec.update(enc), dec.final()]), plain);
  }
});

test("store inspectStatus reports tiers 0, 1, 2 and imports legacy claude-wechat credentials", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "od-wx-"));
  const cfg = path.join(tmp, "config", "account.json");
  assert.equal(inspectStatus(cfg, tmp).tier, 0);

  // Legacy claude-code-wechat credentials fallback
  const legacyDir = path.join(tmp, ".claude", "channels", "wechat");
  fs.mkdirSync(legacyDir, { recursive: true });
  fs.writeFileSync(path.join(legacyDir, "account.json"), JSON.stringify({ token: "tok_legacy", botId: "bot1" }));
  const st1 = inspectStatus(cfg, tmp);
  assert.equal(st1.tier, 1);
  assert.equal(st1.status, "logged_in_unbound");
  assert.equal(loadAccount(cfg, tmp).bot_token, "tok_legacy");

  saveAccount({ bot_token: "tok_own", to_user_id: "wxid_1234567890", context_token: "ctx_abc" }, cfg);
  const st2 = inspectStatus(cfg, tmp);
  assert.equal(st2.tier, 2);
  assert.equal(st2.status, "ready");
});

test("uploadFileAttachment + sendMessageItem emit exact iLink protocol payloads", async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "od-wx-up-"));
  const sample = path.join(tmp, "report.pdf");
  fs.writeFileSync(sample, Buffer.from("%PDF-1.4 hello openDeed"));

  const calls = [];
  const fakeFetch = async (url, init = {}) => {
    calls.push({ url, init });
    if (url.includes("ilink/bot/getuploadurl")) {
      const body = JSON.parse(init.body);
      assert.equal(body.media_type, UPLOAD_MEDIA_FILE);
      assert.equal(body.no_need_thumb, true);
      assert.equal(body.rawsize, fs.statSync(sample).size);
      assert.equal(init.headers.Authorization, "Bearer tok_test");
      assert.equal(init.headers.AuthorizationType, "ilink_bot_token");
      return new Response(JSON.stringify({ upload_full_url: "https://cdn.example/upload?p=1" }), { status: 200 });
    }
    if (url.startsWith("https://cdn.example/upload")) {
      assert.equal(init.method, "POST");
      assert.equal(init.body.byteLength, aesEcbPaddedSize(fs.statSync(sample).size));
      return new Response("", { status: 200, headers: { "x-encrypted-param": "enc_param_xyz" } });
    }
    if (url.includes("ilink/bot/sendmessage")) {
      const body = JSON.parse(init.body);
      assert.equal(body.msg.context_token, "ctx_1");
      assert.equal(body.msg.item_list.length, 1);
      return new Response(JSON.stringify({ ret: 0, message_id: "srv_1" }), { status: 200 });
    }
    throw new Error(`Unexpected URL: ${url}`);
  };

  const uploaded = await uploadFileAttachment({
    baseUrl: "https://ilinkai.weixin.qq.com",
    token: "tok_test",
    toUserId: "u1",
    filePath: sample,
    fetchImpl: fakeFetch,
  });
  assert.equal(uploaded.downloadParam, "enc_param_xyz");
  const fileItem = buildFileItem(uploaded);
  assert.equal(fileItem.type, MSG_ITEM_FILE);
  assert.equal(fileItem.file_item.file_name, "report.pdf");
  assert.equal(fileItem.file_item.media.encrypt_type, 1);

  await sendMessageItem({
    baseUrl: "https://ilinkai.weixin.qq.com",
    token: "tok_test",
    toUserId: "u1",
    contextToken: "ctx_1",
    item: buildTextItem("Summary text"),
    fetchImpl: fakeFetch,
  });
  await sendMessageItem({
    baseUrl: "https://ilinkai.weixin.qq.com",
    token: "tok_test",
    toUserId: "u1",
    contextToken: "ctx_1",
    item: fileItem,
    fetchImpl: fakeFetch,
  });
  assert.equal(calls.length, 4);
  assert.equal(JSON.parse(calls[2].init.body).msg.item_list[0].type, MSG_ITEM_TEXT);
  assert.equal(JSON.parse(calls[3].init.body).msg.item_list[0].type, MSG_ITEM_FILE);
});

test("exportHtmlToPdf converts real OpenDeed HTML report to a valid PDF", { skip: !findBrowser() || !fs.existsSync(EXAMPLE_HTML) }, () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "od-pdf-"));
  const outPdf = path.join(tmp, "bellevue.pdf");
  const res = exportHtmlToPdf(EXAMPLE_HTML, outPdf);
  assert.equal(res.status, "ok");
  assert.ok(res.size_bytes > 20_000, `expected >20KB PDF, got ${res.size_bytes}`);
  assert.equal(fs.readFileSync(outPdf).subarray(0, 5).toString("ascii"), "%PDF-");
});

test("sendReport returns needs_rebind when iLink rejects expired context_token", async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "od-wx-send-"));
  const cfg = path.join(tmp, "account.json");
  saveAccount({ bot_token: "tok_1", base_url: "https://ilinkai.weixin.qq.com", to_user_id: "u1", context_token: "old" }, cfg);
  const prev = process.env.OPENDEED_WECHAT_CONFIG;
  process.env.OPENDEED_WECHAT_CONFIG = cfg;
  try {
    const res = await sendReport(
      { summary: "Test", html: null, pdf: null, files: [], autoPdf: false },
      { fetchImpl: async () => new Response(JSON.stringify({ ret: -1, errmsg: "context expired" }), { status: 200 }) },
    );
    assert.equal(res.code, 1);
    assert.equal(res.body.status, "needs_rebind");
  } finally {
    if (prev === undefined) delete process.env.OPENDEED_WECHAT_CONFIG;
    else process.env.OPENDEED_WECHAT_CONFIG = prev;
  }
});

test("bridge extracts text/voice, chunks replies, enforces owner lock, and persists session", async () => {
  assert.equal(extractInboundText({ item_list: [{ type: 1, text_item: { text: "hello" }, ref_msg: { title: "prev" } }] }), "[Quote: prev]\nhello");
  assert.equal(extractInboundText({ item_list: [{ type: 3, voice_item: { text: "voice note" } }] }), "voice note");
  assert.equal(chunkText("a".repeat(7100), 3500).length, 3);
  assert.ok(buildAgentCommand({ agent: "claude", prompt: "hi", hasSession: true }).args.includes("--continue"));
  assert.deepEqual(buildAgentCommand({ agent: "codex", prompt: "hi", hasSession: true }).args.slice(0, 3), ["exec", "resume", "--last"]);

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "od-br-"));
  const cfg = path.join(tmp, "account.json");
  const acc = { bot_token: "tok", base_url: "https://ilinkai.weixin.qq.com", to_user_id: "owner_1", context_token: "ctx_0" };
  saveAccount(acc, cfg);
  const sent = [];
  const fakeFetch = async (_u, init) => {
    sent.push(JSON.parse(init.body).msg.item_list[0].text_item.text);
    return new Response(JSON.stringify({ ret: 0, message_id: "m1" }), { status: 200 });
  };
  const state = { configPath: cfg, hasSession: false };
  const opts = { agent: "claude", cwd: tmp, ack: false, timeoutSec: 30, extraArgs: [] };

  // Non-owner message must be ignored
  const ignored = await handleInboundMessage({
    acc, state, opts, fetchImpl: fakeFetch,
    msg: { message_type: 1, from_user_id: "stranger_2", context_token: "ctx_x", item_list: [{ type: 1, text_item: { text: "hi" } }] },
  });
  assert.equal(ignored, false);
  assert.equal(sent.length, 0);

  // Owner message runs agent, updates context_token, sets hasSession = true
  const ok = await handleInboundMessage({
    acc, state, opts, fetchImpl: fakeFetch,
    runTurn: async ({ prompt, hasSession }) => `reply:${prompt}:${hasSession}`,
    msg: { message_type: 1, from_user_id: "owner_1", context_token: "ctx_new", item_list: [{ type: 1, text_item: { text: "resend" } }] },
  });
  assert.equal(ok, true);
  assert.equal(state.hasSession, true);
  assert.equal(loadAccount(cfg, tmp).context_token, "ctx_new");
  assert.deepEqual(sent, ["reply:resend:false"]);

  // /new resets session without calling agent
  await handleInboundMessage({
    acc, state, opts, fetchImpl: fakeFetch,
    msg: { message_type: 1, from_user_id: "owner_1", context_token: "ctx_new2", item_list: [{ type: 1, text_item: { text: "/new" } }] },
  });
  assert.equal(state.hasSession, false);
});
