/**
 * WeChat iLink Bot HTTP API & AES-128-ECB CDN upload primitives (zero dependencies, Node >= 18).
 * Protocol matches Tencent's official openclaw-weixin channel (ilinkai.weixin.qq.com).
 */
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

export const DEFAULT_BASE_URL = "https://ilinkai.weixin.qq.com";
export const DEFAULT_CDN_BASE_URL = "https://novac2c.cdn.weixin.qq.com/c2c";
export const BOT_TYPE = "3";
export const CHANNEL_VERSION = "0.1.0";

export const UPLOAD_MEDIA_FILE = 3;
export const MSG_TYPE_USER = 1;
export const MSG_TYPE_BOT = 2;
export const MSG_ITEM_TEXT = 1;
export const MSG_ITEM_FILE = 4;
export const MSG_STATE_FINISH = 2;

function normBase(url) {
  const s = (url || DEFAULT_BASE_URL).trim();
  return s.endsWith("/") ? s : `${s}/`;
}

function randomWechatUin() {
  return Buffer.from(String(crypto.randomBytes(4).readUInt32BE(0)), "utf-8").toString("base64");
}

function buildHeaders(token, bodyStr) {
  const h = {
    "Content-Type": "application/json",
    AuthorizationType: "ilink_bot_token",
    "X-WECHAT-UIN": randomWechatUin(),
  };
  if (bodyStr !== undefined) h["Content-Length"] = String(Buffer.byteLength(bodyStr, "utf-8"));
  if (token?.trim()) h.Authorization = `Bearer ${token.trim()}`;
  return h;
}

export function aesEcbPaddedSize(rawBytes) {
  return Math.ceil((rawBytes + 1) / 16) * 16;
}

export function encryptAes128Ecb(plaintext, keyBuf) {
  const cipher = crypto.createCipheriv("aes-128-ecb", keyBuf, null);
  cipher.setAutoPadding(true);
  return Buffer.concat([cipher.update(plaintext), cipher.final()]);
}

export function generateClientId() {
  return `opendeed-wechat:${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
}

export async function apiPost({ baseUrl, token, endpoint, payload, timeoutMs = 20_000, fetchImpl = fetch }) {
  const body = JSON.stringify({ ...payload, base_info: { channel_version: CHANNEL_VERSION, bot_agent: "OpenDeed/1.0" } });
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetchImpl(new URL(endpoint, normBase(baseUrl)).toString(), {
      method: "POST",
      headers: buildHeaders(token, body),
      body,
      signal: ctrl.signal,
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${text.slice(0, 300)}`);
    return text ? JSON.parse(text) : {};
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchQrCode(baseUrl = DEFAULT_BASE_URL, fetchImpl = fetch) {
  const url = new URL(`ilink/bot/get_bot_qrcode?bot_type=${encodeURIComponent(BOT_TYPE)}`, normBase(baseUrl));
  const res = await fetchImpl(url.toString());
  if (!res.ok) throw new Error(`get_bot_qrcode failed: HTTP ${res.status}`);
  return res.json();
}

export async function pollQrStatus(baseUrl, qrcode, { timeoutMs = 35_000, fetchImpl = fetch } = {}) {
  const url = new URL(`ilink/bot/get_qrcode_status?qrcode=${encodeURIComponent(qrcode)}`, normBase(baseUrl));
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url.toString(), {
      headers: { "iLink-App-ClientVersion": "1" },
      signal: ctrl.signal,
    });
    if (!res.ok) throw new Error(`get_qrcode_status failed: HTTP ${res.status}`);
    return await res.json();
  } catch (err) {
    if (err?.name === "AbortError") return { status: "wait" };
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function getUpdates({ baseUrl, token, syncBuf = "", timeoutMs = 35_000, fetchImpl = fetch }) {
  try {
    return await apiPost({
      baseUrl,
      token,
      endpoint: "ilink/bot/getupdates",
      payload: { get_updates_buf: syncBuf },
      timeoutMs,
      fetchImpl,
    });
  } catch (err) {
    if (err?.name === "AbortError") return { ret: 0, msgs: [], get_updates_buf: syncBuf };
    throw err;
  }
}

export async function uploadFileAttachment({ baseUrl, cdnBaseUrl = DEFAULT_CDN_BASE_URL, token, toUserId, filePath, fetchImpl = fetch }) {
  const plaintext = await fs.readFile(filePath);
  const rawsize = plaintext.length;
  const rawfilemd5 = crypto.createHash("md5").update(plaintext).digest("hex");
  const filesize = aesEcbPaddedSize(rawsize);
  const filekey = crypto.randomBytes(16).toString("hex");
  const aeskeyBuf = crypto.randomBytes(16);
  const aeskeyHex = aeskeyBuf.toString("hex");

  const up = await apiPost({
    baseUrl,
    token,
    endpoint: "ilink/bot/getuploadurl",
    payload: {
      filekey,
      media_type: UPLOAD_MEDIA_FILE,
      to_user_id: toUserId,
      rawsize,
      rawfilemd5,
      filesize,
      no_need_thumb: true,
      aeskey: aeskeyHex,
    },
    fetchImpl,
  });

  const cdnUrl = up.upload_full_url?.trim()
    || (up.upload_param
      ? `${cdnBaseUrl.replace(/\/$/, "")}/upload?encrypted_query_param=${encodeURIComponent(up.upload_param)}&filekey=${encodeURIComponent(filekey)}`
      : null);
  if (!cdnUrl) throw new Error(`getuploadurl returned no upload URL: ${JSON.stringify(up)}`);

  const ciphertext = encryptAes128Ecb(plaintext, aeskeyBuf);
  const res = await fetchImpl(cdnUrl, {
    method: "POST",
    headers: { "Content-Type": "application/octet-stream" },
    body: new Uint8Array(ciphertext),
  });
  if (!res.ok) throw new Error(`CDN upload failed: HTTP ${res.status} ${res.headers.get("x-error-message") || ""}`.trim());
  const downloadParam = res.headers.get("x-encrypted-param");
  if (!downloadParam) throw new Error("CDN upload response missing x-encrypted-param header");

  return {
    fileName: path.basename(filePath),
    fileSize: rawsize,
    aeskeyHex,
    downloadParam,
  };
}

export async function sendMessageItem({ baseUrl, token, toUserId, contextToken, item, fetchImpl = fetch }) {
  const clientId = generateClientId();
  const resp = await apiPost({
    baseUrl,
    token,
    endpoint: "ilink/bot/sendmessage",
    payload: {
      msg: {
        from_user_id: "",
        to_user_id: toUserId,
        client_id: clientId,
        message_type: MSG_TYPE_BOT,
        message_state: MSG_STATE_FINISH,
        item_list: [item],
        ...(contextToken ? { context_token: contextToken } : {}),
      },
    },
    fetchImpl,
  });
  if (resp?.ret && resp.ret !== 0) {
    throw new Error(`sendmessage ret=${resp.ret}: ${resp.errmsg || JSON.stringify(resp)}`);
  }
  return { clientId, serverMessageId: resp?.message_id };
}

export function buildTextItem(text) {
  return { type: MSG_ITEM_TEXT, text_item: { text } };
}

export function buildFileItem(uploaded) {
  return {
    type: MSG_ITEM_FILE,
    file_item: {
      media: {
        encrypt_query_param: uploaded.downloadParam,
        aes_key: Buffer.from(uploaded.aeskeyHex).toString("base64"),
        encrypt_type: 1,
      },
      file_name: uploaded.fileName,
      len: String(uploaded.fileSize),
    },
  };
}
