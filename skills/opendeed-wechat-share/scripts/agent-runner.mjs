/**
 * Subprocess runner that forwards an inbound WeChat prompt to local Claude Code or Codex CLI.
 * Zero dependencies; inherits the user's local MCP servers and installed Skills.
 */
import { spawn } from "node:child_process";

const WECHAT_SYSTEM_HINT =
  "[Incoming message from the user's WeChat ClawBot chat. Reply concisely in plain text " +
  "(no markdown tables unless necessary). If the user asks to send or resend a report, run " +
  "`wechat-send.mjs` with `--html ... --auto-pdf`—the fresh context_token is already saved.]";

export function buildAgentCommand({ agent, prompt, hasSession, extraArgs = [] }) {
  const fullPrompt = `${WECHAT_SYSTEM_HINT}\n\nUser message:\n${prompt}`;
  if (agent === "codex") {
    const args = hasSession
      ? ["exec", "resume", "--last", ...extraArgs, fullPrompt]
      : ["exec", ...extraArgs, fullPrompt];
    return { bin: process.platform === "win32" ? "codex.cmd" : "codex", args };
  }
  const args = ["-p", fullPrompt, "--output-format", "text"];
  if (hasSession) args.push("--continue");
  if (extraArgs.length) args.push(...extraArgs);
  return { bin: process.platform === "win32" ? "claude.cmd" : "claude", args };
}

export function runAgentTurn({ agent = "claude", prompt, cwd = process.cwd(), hasSession = false, extraArgs = [], timeoutMs = 600_000 }) {
  const { bin, args } = buildAgentCommand({ agent, prompt, hasSession, extraArgs });
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, {
      cwd,
      shell: process.platform === "win32",
      stdio: ["ignore", "pipe", "pipe"],
      env: process.env,
    });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill("SIGTERM");
      reject(new Error(`${agent} timed out after ${Math.round(timeoutMs / 1000)}s`));
    }, timeoutMs);

    child.stdout.on("data", (d) => { stdout += d.toString("utf-8"); });
    child.stderr.on("data", (d) => { stderr += d.toString("utf-8"); });
    child.on("error", (err) => {
      clearTimeout(timer);
      reject(new Error(`Failed to launch ${bin}: ${err.message}`));
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code !== 0) {
        reject(new Error(`${agent} exited with code ${code}: ${(stderr || stdout).trim().slice(0, 400)}`));
        return;
      }
      resolve(stdout.trim() || "(Completed with no text output.)");
    });
  });
}

export function chunkText(text, maxChars = 3500) {
  const s = String(text || "").trim();
  if (!s) return [];
  if (s.length <= maxChars) return [s];
  const chunks = [];
  for (let i = 0; i < s.length; i += maxChars) {
    chunks.push(s.slice(i, i + maxChars));
  }
  return chunks;
}
