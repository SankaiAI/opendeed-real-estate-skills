#!/usr/bin/env node
/**
 * WeChat ClawBot (iLink) auth CLI for opendeed-wechat-share.
 * Subcommands: check [--json] | login [--timeout 180] [--open] | bind [--timeout 120] | logout
 */
import { spawn } from "node:child_process";
import { pathToFileURL } from "node:url";
import {
  DEFAULT_BASE_URL,
  DEFAULT_CDN_BASE_URL,
  MSG_TYPE_USER,
  buildTextItem,
  fetchQrCode,
  getUpdates,
  pollQrStatus,
  sendMessageItem,
} from "./ilink-api.mjs";
import { defaultConfigPath, inspectStatus, loadAccount, removeAccount, saveAccount } from "./store.mjs";

function parseArgs(argv) {
  const cmd = argv[0] || "check";
  const opts = { json: false, open: false, timeout: 180 };
  for (let i = 1; i < argv.length; i++) {
    if (argv[i] === "--json") opts.json = true;
    else if (argv[i] === "--open") opts.open = true;
    else if (argv[i] === "--timeout" && argv[i + 1]) opts.timeout = Number(argv[++i]) || 180;
  }
  return { cmd, opts };
}

function openUrlInBrowser(url) {
  try {
    if (process.platform === "win32") spawn("cmd", ["/c", "start", "", url], { detached: true, stdio: "ignore" }).unref();
    else if (process.platform === "darwin") spawn("open", [url], { detached: true, stdio: "ignore" }).unref();
    else spawn("xdg-open", [url], { detached: true, stdio: "ignore" }).unref();
    return true;
  } catch {
    return false;
  }
}

function out(obj, asJson) {
  console.log(asJson ? JSON.stringify(obj, null, 2) : Object.entries(obj).map(([k, v]) => `${k}: ${v}`).join("\n"));
}

async function runLogin(opts) {
  let baseUrl = DEFAULT_BASE_URL;
  const qr = await fetchQrCode(baseUrl);
  if (!qr?.qrcode || !qr?.qrcode_img_content) {
    throw new Error(`Unexpected get_bot_qrcode response: ${JSON.stringify(qr)}`);
  }
  const qrUrl = qr.qrcode_img_content;
  if (opts.open) openUrlInBrowser(qrUrl);
  console.error(`WeChat ClawBot QR URL:\n${qrUrl}\nOpen this link or scan with WeChat on your phone, then confirm login...`);

  const deadline = Date.now() + opts.timeout * 1000;
  while (Date.now() < deadline) {
    const st = await pollQrStatus(baseUrl, qr.qrcode, { timeoutMs: 35_000 });
    if (st.status === "scaned_but_redirect" && st.redirect_host) {
      baseUrl = `https://${st.redirect_host}`;
      continue;
    }
    if (st.status === "scaned") {
      console.error("QR scanned. Please tap Confirm in WeChat...");
      continue;
    }
    if (st.status === "expired") {
      out({ status: "expired", message: "QR code expired before confirmation. Re-run login." }, opts.json);
      return 1;
    }
    if (st.status === "confirmed" && st.bot_token) {
      const savedPath = saveAccount({
        bot_token: st.bot_token,
        base_url: st.baseurl || baseUrl,
        cdn_base_url: DEFAULT_CDN_BASE_URL,
        bot_id: st.ilink_bot_id || "",
        to_user_id: st.ilink_user_id || "",
        context_token: "",
        sync_buf: "",
        logged_in_at: new Date().toISOString(),
      });
      out({
        status: "logged_in_unbound",
        config_path: savedPath,
        bot_id: st.ilink_bot_id || null,
        next_step: "Run `wechat-auth.mjs bind` and send one message (e.g. 'hi') to your WeChat ClawBot chat.",
      }, opts.json);
      return 0;
    }
  }
  out({ status: "timeout", message: `Timed out after ${opts.timeout}s waiting for QR confirmation.` }, opts.json);
  return 1;
}

async function runBind(opts) {
  const acc = loadAccount();
  if (!acc?.bot_token) {
    out({ status: "not_logged_in", message: "Run `wechat-auth.mjs login` first." }, opts.json);
    return 1;
  }
  console.error("Open your WeChat ClawBot chat and send any message (e.g. 'hi') to bind this session...");
  let syncBuf = acc.sync_buf || "";
  const deadline = Date.now() + opts.timeout * 1000;
  while (Date.now() < deadline) {
    const upd = await getUpdates({ baseUrl: acc.base_url, token: acc.bot_token, syncBuf, timeoutMs: 35_000 });
    if (upd.get_updates_buf) syncBuf = upd.get_updates_buf;
    const msg = (upd.msgs || []).find((m) => m.message_type === MSG_TYPE_USER && m.from_user_id && m.context_token);
    if (msg) {
      const updated = {
        ...acc,
        to_user_id: msg.from_user_id,
        context_token: msg.context_token,
        sync_buf: syncBuf,
        context_updated_at: new Date().toISOString(),
      };
      const savedPath = saveAccount(updated, defaultConfigPath());
      try {
        await sendMessageItem({
          baseUrl: updated.base_url,
          token: updated.bot_token,
          toUserId: updated.to_user_id,
          contextToken: updated.context_token,
          item: buildTextItem("OpenDeed WeChat channel connected. Future property reports (PDF + HTML) will be delivered here."),
        });
      } catch {
        // Non-fatal: binding succeeded even if confirmation echo failed.
      }
      out({ status: "ready", config_path: savedPath, context_updated_at: updated.context_updated_at }, opts.json);
      return 0;
    }
  }
  out({ status: "timeout", message: `No message received within ${opts.timeout}s.` }, opts.json);
  return 1;
}

export async function main(argv = process.argv.slice(2)) {
  const { cmd, opts } = parseArgs(argv);
  if (cmd === "check") {
    const st = inspectStatus();
    out(st, opts.json);
    return st.status === "ready" ? 0 : 1;
  }
  if (cmd === "login") return runLogin(opts);
  if (cmd === "bind") return runBind(opts);
  if (cmd === "logout") {
    removeAccount();
    out({ status: "logged_out", config_path: defaultConfigPath() }, opts.json);
    return 0;
  }
  console.error("Usage: node wechat-auth.mjs <check|login|bind|logout> [--json] [--open] [--timeout SEC]");
  return 2;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().then((code) => process.exit(code)).catch((err) => {
    console.error(JSON.stringify({ status: "error", message: String(err?.message || err) }));
    process.exit(1);
  });
}
