/**
 * Local credential & session store for opendeed-wechat-share.
 * Stored strictly outside any git repo (~/.config/opendeed-wechat/account.json).
 * Also auto-detects existing ~/.claude/channels/wechat/account.json if present.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DEFAULT_BASE_URL, DEFAULT_CDN_BASE_URL } from "./ilink-api.mjs";

export function defaultConfigPath(home = os.homedir()) {
  return process.env.OPENDEED_WECHAT_CONFIG || path.join(home, ".config", "opendeed-wechat", "account.json");
}

export function legacyClaudeChannelPath(home = os.homedir()) {
  return path.join(home, ".claude", "channels", "wechat", "account.json");
}

function readJsonSafe(filePath) {
  try {
    if (!fs.existsSync(filePath)) return null;
    return JSON.parse(fs.readFileSync(filePath, "utf-8"));
  } catch {
    return null;
  }
}

/** Load account config, falling back to claude-code-wechat credentials if user already logged in there. */
export function loadAccount(configPath = defaultConfigPath(), home = os.homedir()) {
  const own = readJsonSafe(configPath);
  if (own?.bot_token) return { ...own, _source: configPath };
  const legacy = readJsonSafe(legacyClaudeChannelPath(home));
  if (legacy?.token || legacy?.bot_token) {
    return {
      bot_token: legacy.bot_token || legacy.token,
      base_url: legacy.base_url || legacy.baseUrl || DEFAULT_BASE_URL,
      cdn_base_url: legacy.cdn_base_url || DEFAULT_CDN_BASE_URL,
      bot_id: legacy.bot_id || legacy.botId || "",
      to_user_id: legacy.to_user_id || legacy.userId || legacy.ilink_user_id || "",
      context_token: legacy.context_token || "",
      sync_buf: legacy.sync_buf || "",
      _source: legacyClaudeChannelPath(home),
    };
  }
  return null;
}

export function saveAccount(data, configPath = defaultConfigPath()) {
  const clean = { ...data };
  delete clean._source;
  fs.mkdirSync(path.dirname(configPath), { recursive: true });
  fs.writeFileSync(configPath, JSON.stringify(clean, null, 2) + "\n", { mode: 0o600 });
  return configPath;
}

export function removeAccount(configPath = defaultConfigPath()) {
  if (fs.existsSync(configPath)) fs.unlinkSync(configPath);
}

/** Return structured status tier (modeled after claude-seo google_auth.py --check --json). */
export function inspectStatus(configPath = defaultConfigPath(), home = os.homedir()) {
  const acc = loadAccount(configPath, home);
  if (!acc?.bot_token) {
    return {
      tier: 0,
      status: "not_logged_in",
      config_path: configPath,
      next_step: "Run `wechat-auth.mjs login` to scan the WeChat ClawBot QR code.",
    };
  }
  if (!acc.to_user_id || !acc.context_token) {
    return {
      tier: 1,
      status: "logged_in_unbound",
      config_path: acc._source,
      bot_id: acc.bot_id || null,
      next_step: "Run `wechat-auth.mjs bind` and send one message (e.g. 'hi') to your WeChat ClawBot chat.",
    };
  }
  return {
    tier: 2,
    status: "ready",
    config_path: acc._source,
    base_url: acc.base_url || DEFAULT_BASE_URL,
    bot_id: acc.bot_id || null,
    to_user_id_preview: acc.to_user_id.length > 10 ? `${acc.to_user_id.slice(0, 6)}...${acc.to_user_id.slice(-4)}` : "***",
    context_updated_at: acc.context_updated_at || null,
  };
}
