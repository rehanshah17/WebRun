# webrun-demo

Tiny proof-of-concept showing audit trails, detailed logs, and basic fault tolerance for web automation.

## Run

Install dependencies:

```bash
npm install
npx playwright install
```

Start the local demo site (in a separate terminal):

```bash
python3 -m http.server 8000 --directory site
```

Run the demo:

```bash
node demo.js --out runs/demo1 --retry 2
```

## What to show a professor

- `runs/demo1/events.jsonl` is the append-only audit trail.
- `runs/demo1/steps/*.png` are per-step evidence screenshots.
- `runs/demo1/console.log` captures page console output.
- `runs/demo1/report.html` is the human-readable report.
- The retry mechanism demonstrates fault tolerance against the flaky success delay.
