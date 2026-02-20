const fs = require("fs");
const path = require("path");

function createWebRun({ outDir, retry = 0, backoffMs = 200 } = {}) {
  if (!outDir) {
    throw new Error("outDir is required");
  }

  const stepsDir = path.join(outDir, "steps");
  fs.mkdirSync(stepsDir, { recursive: true });

  const eventsPath = path.join(outDir, "events.jsonl");
  const consolePath = path.join(outDir, "console.log");

  let stepCounter = 0;

  function logEvent(event) {
    fs.appendFileSync(eventsPath, JSON.stringify(event) + "\n");
  }

  function attachPage(page) {
    page.on("console", (msg) => {
      const line = `[${new Date().toISOString()}] ${msg.type()}: ${msg.text()}\n`;
      fs.appendFileSync(consolePath, line);
    });
  }

  async function step(page, name, fn) {
    const stepId = String(stepCounter++).padStart(3, "0");
    const screenshotRel = path.join("steps", `${stepId}.png`);
    const screenshotAbs = path.join(outDir, screenshotRel);
    const maxAttempts = 1 + Math.max(0, retry);

    logEvent({
      type: "step_start",
      timestamp: new Date().toISOString(),
      stepId,
      name,
      attempt: 1,
      durationMs: 0,
      screenshot: screenshotRel,
    });

    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      const attemptStart = Date.now();
      try {
        await fn(page);
        await page.screenshot({ path: screenshotAbs, fullPage: true });
        logEvent({
          type: "step_end",
          timestamp: new Date().toISOString(),
          stepId,
          name,
          attempt,
          durationMs: Date.now() - attemptStart,
          ok: true,
          screenshot: screenshotRel,
        });
        return;
      } catch (err) {
        const durationMs = Date.now() - attemptStart;
        await page.screenshot({ path: screenshotAbs, fullPage: true });
        logEvent({
          type: "attempt_fail",
          timestamp: new Date().toISOString(),
          stepId,
          name,
          attempt,
          durationMs,
          error: err && err.stack ? err.stack : String(err),
          screenshot: screenshotRel,
        });

        if (attempt < maxAttempts) {
          const waitMs = backoffMs * attempt;
          await new Promise((r) => setTimeout(r, waitMs));
          continue;
        }

        logEvent({
          type: "step_end",
          timestamp: new Date().toISOString(),
          stepId,
          name,
          attempt,
          durationMs,
          ok: false,
          error: err && err.stack ? err.stack : String(err),
          screenshot: screenshotRel,
        });
        throw err;
      }
    }
  }

  function finalize() {
    const reportPath = path.join(outDir, "report.html");
    let events = [];
    if (fs.existsSync(eventsPath)) {
      const lines = fs.readFileSync(eventsPath, "utf8").trim().split("\n");
      events = lines.filter(Boolean).map((l) => JSON.parse(l));
    }

    const steps = new Map();
    for (const e of events) {
      const existing = steps.get(e.stepId) || {
        stepId: e.stepId,
        name: e.name,
        ok: null,
        attempts: 0,
        durationMs: null,
        screenshot: e.screenshot,
        error: null,
      };
      if (typeof e.attempt === "number") {
        existing.attempts = Math.max(existing.attempts, e.attempt);
      }
      if (e.type === "step_end") {
        existing.ok = e.ok;
        existing.durationMs = e.durationMs;
        existing.screenshot = e.screenshot || existing.screenshot;
        existing.error = e.ok ? null : e.error || existing.error;
      }
      steps.set(e.stepId, existing);
    }

    const rows = Array.from(steps.values())
      .sort((a, b) => a.stepId.localeCompare(b.stepId))
      .map((s) => {
        const status = s.ok ? "OK" : "FAIL";
        const errorHtml = s.ok
          ? ""
          : `<pre>${escapeHtml(s.error || "Unknown error")}</pre>`;
        return `<tr>
  <td>${s.stepId}</td>
  <td>${escapeHtml(s.name || "")}</td>
  <td>${status}</td>
  <td>${s.attempts}</td>
  <td>${s.durationMs == null ? "" : s.durationMs}</td>
  <td><a href="${s.screenshot}">screenshot</a></td>
  <td>${errorHtml}</td>
</tr>`;
      })
      .join("\n");

    const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>WebRun Report</title>
  <style>
    body { font-family: Arial, sans-serif; padding: 16px; }
    table { border-collapse: collapse; width: 100%; }
    th, td { border: 1px solid #ccc; padding: 6px 8px; vertical-align: top; }
    th { background: #f3f3f3; }
    pre { white-space: pre-wrap; margin: 0; }
  </style>
</head>
<body>
  <h1>WebRun Report</h1>
  <table>
    <thead>
      <tr>
        <th>Step</th>
        <th>Name</th>
        <th>Status</th>
        <th>Attempts</th>
        <th>Duration (ms)</th>
        <th>Screenshot</th>
        <th>Error</th>
      </tr>
    </thead>
    <tbody>
${rows}
    </tbody>
  </table>
</body>
</html>`;

    fs.writeFileSync(reportPath, html);
    return reportPath;
  }

  return { attachPage, step, finalize };
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

module.exports = { createWebRun };
