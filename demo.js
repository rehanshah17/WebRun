const path = require("path");
const { chromium } = require("playwright");
const { createWebRun } = require("./webrun");

function parseArgs(argv) {
  const args = { outDir: "runs/demo", retry: 0, backoffMs: 200 };
  for (let i = 2; i < argv.length; i += 1) {
    const val = argv[i + 1];
    if (argv[i] === "--out" && val) args.outDir = val;
    if (argv[i] === "--retry" && val) args.retry = Number(val);
    if (argv[i] === "--backoff" && val) args.backoffMs = Number(val);
  }
  return args;
}

async function main() {
  const { outDir, retry, backoffMs } = parseArgs(process.argv);
  const wr = createWebRun({ outDir, retry, backoffMs });

  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  wr.attachPage(page);

  try {
    await wr.step(page, "open app", async () => {
      await page.goto("http://localhost:8000", { waitUntil: "load" });
    });

    await wr.step(page, "fill login fields", async () => {
      await page.fill("#username", "demo");
      await page.fill("#password", "demo");
    });

    await wr.step(page, "click login", async () => {
      await page.click("#login");
      await page.waitForSelector("#create:not([disabled])", { timeout: 1000 });
    });

    await wr.step(page, "click create item", async () => {
      await page.click("#create");
    });

    await wr.step(page, "verify success message", async () => {
      await page.waitForSelector("#success.ready", { timeout: 700 });
    });
  } finally {
    const report = wr.finalize();
    await browser.close();
    console.log(`Report: ${path.resolve(report)}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
