#!/usr/bin/env node
/**
 * Two-way WeChat ClawBot bridge daemon for OpenDeed.
 * Keeps WeChat ClawBot online via long-polling `ilink/bot/getupdates` and forwards
 * owner messages directly to local Claude Code (`--agent claude`) or Codex (`--agent codex`).
 */
import path from "node:path";
import { pathToFileURL } from "node:url";
import { chunkText, runAgentTurn } from "./agent-runner.mjs";
import {
  MSG_ITEM_TEXT,
  MSG_TYPE_USER,
  buildTextItem,
  getUpdates,
  sendMessageItem,
} from "./ilink-api.mjs";
import { defaultConfigPath, loadAccount, saveAccount } from "./store.mjs";

const MSG_ITEM_VOICE = 3;

export function extractInboundText(msg) {
  for (const item of msg?.item_list || []) {
    if (item.type === MSG_ITEM_TEXT && item.text_item?.text) {
      const ref = item.ref_msg?.title ? `[Quote: ${item.ref_msg.title}]\n` : "";
      return `${ref}${item.text_item.text}`.trim();
    }
    if (item.type === MSG_ITEM_VOICE && item.voice_item?.text) {
      return item.voice_item.text.trim();
    }
  }
  return "";
}

function parseArgs(argv) {
  const opts = { agent: "claude", cwd: process.cwd(), ack: true, timeoutSec: 600, extraArgs: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--agent" && argv[i + 1]) opts.agent = argv[++i];
    else if (a === "--cwd" && argv[i + 1]) opts.cwd = path.resolve(argv[++i]);
    else if (a === "--no-ack") opts.ack = false;
    else if (a === "--timeout" && argv[i + 1]) opts.timeoutSec = Number(argv[++i]) || 600;
    else if (a === "--") { opts.extraArgs = argv.slice(i + 1); break; }
  }
  return opts;
}

async function replyText(acc, text, fetchImpl = fetch) {
  for (const part of chunkText(text)) {
    await sendMessageItem({
      baseUrl: acc.base_url,
      token: acc.bot_token,
      toUserId: acc.to_user_id,
      contextToken: acc.context_token,
      item: buildTextItem(part),
      fetchImpl,
    });
  }
}

export async function handleInboundMessage({ acc, msg, state, opts, runTurn = runAgentTurn, fetchImpl = fetch }) {
  if (msg?.message_type !== MSG_TYPE_USER || !msg.from_user_id) return false;
  if (acc.to_user_id && msg.from_user_id !== acc.to_user_id) {
    console.error(`[bridge] Ignored message from non-owner sender.`);
    return false;
  }
  const text = extractInboundText(msg);
  if (!text) return false;

  acc.to_user_id = msg.from_user_id;
  if (msg.context_token) {
    acc.context_token = msg.context_token;
    acc.context_updated_at = new Date().toISOString();
  }
  saveAccount(acc, state.configPath);

  if (text === "/new" || text === "/reset") {
    state.hasSession = false;
    await replyText(acc, `Session reset. Next message starts a fresh ${opts.agent} conversation.`, fetchImpl);
    return true;
  }
  if (text === "/status") {
    await replyText(acc, `OpenDeed bridge online.\nAgent: ${opts.agent}\nWorkspace: ${opts.cwd}\nSession active: ${state.hasSession}`, fetchImpl);
    return true;
  }

  console.error(`[bridge] << ${text.slice(0, 120)}`);
  if (opts.ack) {
    await replyText(acc, `Received. Running ${opts.agent}...`, fetchImpl).catch(() => {});
  }
  try {
    const reply = await runTurn({
      agent: opts.agent,
      prompt: text,
      cwd: opts.cwd,
      hasSession: state.hasSession,
      extraArgs: opts.extraArgs,
      timeoutMs: opts.timeoutSec * 1000,
    });
    state.hasSession = true;
    await replyText(acc, reply, fetchImpl);
    console.error(`[bridge] >> replied (${reply.length} chars)`);
  } catch (err) {
    const errMsg = `Error running ${opts.agent}: ${String(err?.message || err)}`;
    console.error(`[bridge] ${errMsg}`);
    await replyText(acc, errMsg, fetchImpl).catch(() => {});
  }
  return true;
}

export async function main(argv = process.argv.slice(2)) {
  const opts = parseArgs(argv);
  const configPath = defaultConfigPath();
  const acc = loadAccount(configPath);
  if (!acc?.bot_token) {
    console.error("Not logged in. Run `node wechat-auth.mjs login --open` first.");
    return 1;
  }
  let stopped = false;
  const stop = () => { stopped = true; console.error("\n[bridge] Stopping..."); };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);

  const state = { configPath, hasSession: false };
  console.error(`[bridge] Online (agent=${opts.agent}, cwd=${opts.cwd}). Send messages in WeChat ClawBot; /new resets session, /status checks health.`);

  let failures = 0;
  while (!stopped) {
    try {
      const upd = await getUpdates({ baseUrl: acc.base_url, token: acc.bot_token, syncBuf: acc.sync_buf || "", timeoutMs: 35_000 });
      failures = 0;
      if (upd.get_updates_buf) {
        acc.sync_buf = upd.get_updates_buf;
        saveAccount(acc, configPath);
      }
      for (const msg of upd.msgs || []) {
        if (stopped) break;
        await handleInboundMessage({ acc, msg, state, opts });
      }
    } catch (err) {
      failures++;
      const delay = Math.min(30_000, failures * 3_000);
      console.error(`[bridge] poll error (${failures}): ${err?.message || err}. Retrying in ${delay / 1000}s...`);
      await new Promise((r) => setTimeout(r, delay));
    }
  }
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().then((code) => process.exit(code));
}
