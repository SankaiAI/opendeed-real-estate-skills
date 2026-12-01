#!/usr/bin/env node
/**
 * Send an OpenDeed report (summary text + auto-exported 16:9 PDF + self-contained HTML)
 * to the user's bound WeChat ClawBot chat window.
 */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { exportHtmlToPdf } from "./export-pdf.mjs";
import { buildFileItem, buildTextItem, sendMessageItem, uploadFileAttachment } from "./ilink-api.mjs";
import { inspectStatus, loadAccount } from "./store.mjs";

function parseArgs(argv) {
  const opts = { html: null, pdf: null, files: [], summary: "", summaryFile: null, autoPdf: false, json: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--html") opts.html = argv[++i];
    else if (a === "--pdf") opts.pdf = argv[++i];
    else if (a === "--file") opts.files.push(argv[++i]);
    else if (a === "--summary") opts.summary = argv[++i];
    else if (a === "--summary-file") opts.summaryFile = argv[++i];
    else if (a === "--auto-pdf") opts.autoPdf = true;
    else if (a === "--json") opts.json = true;
  }
  return opts;
}

export async function sendReport(opts, { fetchImpl = fetch } = {}) {
  const st = inspectStatus();
  if (st.status !== "ready") {
    return { code: 1, body: st };
  }
  const acc = loadAccount();
  let summary = opts.summary || "";
  if (opts.summaryFile) summary = fs.readFileSync(opts.summaryFile, "utf-8").trim();

  let pdfPath = opts.pdf ? path.resolve(opts.pdf) : null;
  let pdfExport = null;
  if (!pdfPath && opts.html && opts.autoPdf) {
    pdfExport = exportHtmlToPdf(opts.html);
    pdfPath = pdfExport.pdf_path;
  }

  const attachments = [];
  if (pdfPath) attachments.push(pdfPath);
  if (opts.html) attachments.push(path.resolve(opts.html));
  for (const f of opts.files || []) attachments.push(path.resolve(f));

  if (!summary && attachments.length === 0) {
    return { code: 2, body: { status: "error", message: "Provide --summary and/or --html / --pdf / --file." } };
  }
  for (const fp of attachments) {
    if (!fs.existsSync(fp)) return { code: 1, body: { status: "error", message: `File not found: ${fp}` } };
  }

  const delivered = [];
  try {
    if (summary) {
      const r = await sendMessageItem({
        baseUrl: acc.base_url,
        token: acc.bot_token,
        toUserId: acc.to_user_id,
        contextToken: acc.context_token,
        item: buildTextItem(summary),
        fetchImpl,
      });
      delivered.push({ kind: "text", chars: summary.length, message_id: r.clientId });
    }
    for (const fp of attachments) {
      const uploaded = await uploadFileAttachment({
        baseUrl: acc.base_url,
        cdnBaseUrl: acc.cdn_base_url,
        token: acc.bot_token,
        toUserId: acc.to_user_id,
        filePath: fp,
        fetchImpl,
      });
      const r = await sendMessageItem({
        baseUrl: acc.base_url,
        token: acc.bot_token,
        toUserId: acc.to_user_id,
        contextToken: acc.context_token,
        item: buildFileItem(uploaded),
        fetchImpl,
      });
      delivered.push({
        kind: "file",
        file_name: uploaded.fileName,
        size_bytes: uploaded.fileSize,
        message_id: r.clientId,
      });
    }
    return {
      code: 0,
      body: {
        status: "sent",
        delivered,
        ...(pdfExport ? { exported_pdf: pdfExport.pdf_path } : {}),
      },
    };
  } catch (err) {
    const msg = String(err?.message || err);
    const rebind = /context|session|expired|ret=-?\d+/i.test(msg);
    return {
      code: 1,
      body: {
        status: rebind ? "needs_rebind" : "error",
        message: msg,
        delivered,
        ...(rebind ? { next_step: "Run `wechat-auth.mjs bind` and send one message in your WeChat ClawBot chat, then retry." } : {}),
      },
    };
  }
}

export async function main(argv = process.argv.slice(2)) {
  const opts = parseArgs(argv);
  const { code, body } = await sendReport(opts);
  console.log(opts.json ? JSON.stringify(body, null, 2) : JSON.stringify(body));
  return code;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().then((code) => process.exit(code));
}
