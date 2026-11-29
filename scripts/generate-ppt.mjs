import path from 'node:path';
import { fileURLToPath } from 'node:url';
import PptxGenJS from 'pptxgenjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const outPath = path.resolve(__dirname, '..', 'Plantz_DevOps_Presentation.pptx');

const pptx = new PptxGenJS();
pptx.layout = 'LAYOUT_WIDE'; // 13.333 x 7.5 in
pptx.author = 'plantz Engineering';
pptx.company = 'plantz Forest & Nursery OS';
pptx.subject = 'Fundamental DevOps of Tree Plantation and Monitoring System';
pptx.title = 'Fundamental DevOps of Tree Plantation and Monitoring System (plantz)';

const C = {
  bg: '020617',
  card: '0F172A',
  cardAlt: '111C33',
  border: '1E293B',
  emerald: '10B981',
  emeraldDark: '064E3B',
  teal: '14B8A6',
  sky: '38BDF8',
  amber: 'F59E0B',
  rose: 'F43F5E',
  indigo: '818CF8',
  text: 'F8FAFC',
  muted: '94A3B8',
  dim: '64748B'
};

function addSlideShell(slide, title, subtitle, pageNum) {
  slide.background = { color: C.bg };

  // Top accent bar
  slide.addShape(pptx.ShapeType.rect, {
    x: 0,
    y: 0,
    w: 13.333,
    h: 0.08,
    fill: { color: C.emerald }
  });

  // Title & Subtitle
  slide.addText(title, {
    x: 0.6,
    y: 0.35,
    w: 10.8,
    h: 0.5,
    fontSize: 24,
    bold: true,
    color: C.text,
    fontFace: 'Segoe UI'
  });

  if (subtitle) {
    slide.addText(subtitle, {
      x: 0.6,
      y: 0.85,
      w: 11.5,
      h: 0.32,
      fontSize: 12,
      color: C.muted,
      fontFace: 'Segoe UI'
    });
  }

  // Footer
  slide.addText('plantz • Tree Plantation, IoT Telemetry & DevOps Architecture', {
    x: 0.6,
    y: 7.05,
    w: 9.0,
    h: 0.28,
    fontSize: 10,
    color: C.dim,
    fontFace: 'Segoe UI'
  });

  slide.addText(`Slide ${pageNum} / 10`, {
    x: 11.4,
    y: 7.05,
    w: 1.3,
    h: 0.28,
    fontSize: 10,
    align: 'right',
    color: C.emerald,
    bold: true,
    fontFace: 'Segoe UI'
  });
}

function addCard(slide, { x, y, w, h, title, body, accent = C.emerald, fill = C.card }) {
  slide.addShape(pptx.ShapeType.roundRect, {
    x,
    y,
    w,
    h,
    rectRadius: 0.08,
    fill: { color: fill },
    line: { color: C.border, width: 1 }
  });
  slide.addShape(pptx.ShapeType.rect, {
    x,
    y,
    w: 0.08,
    h,
    fill: { color: accent }
  });
  if (title) {
    slide.addText(title, {
      x: x + 0.22,
      y: y + 0.14,
      w: w - 0.34,
      h: 0.34,
      fontSize: 14,
      bold: true,
      color: accent,
      fontFace: 'Segoe UI'
    });
  }
  if (body) {
    slide.addText(body, {
      x: x + 0.22,
      y: y + 0.5,
      w: w - 0.36,
      h: h - 0.62,
      fontSize: 11.5,
      color: C.text,
      valign: 'top',
      fontFace: 'Segoe UI',
      lineSpacingMultiple: 1.2
    });
  }
}

// =========================================================================
// SLIDE 1: TITLE SLIDE
// =========================================================================
{
  const s = pptx.addSlide();
  s.background = { color: C.bg };

  // Decorative top and bottom bars
  s.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 13.333, h: 0.12, fill: { color: C.emerald } });
  s.addShape(pptx.ShapeType.roundRect, {
    x: 0.8,
    y: 1.35,
    w: 2.4,
    h: 0.42,
    rectRadius: 0.2,
    fill: { color: C.emeraldDark },
    line: { color: C.emerald, width: 1 }
  });
  s.addText('PLANTZ DEVOPS BRIEF', {
    x: 0.8,
    y: 1.38,
    w: 2.4,
    h: 0.36,
    fontSize: 11,
    bold: true,
    color: C.emerald,
    align: 'center',
    fontFace: 'Segoe UI'
  });

  s.addText('Fundamental DevOps of\nTree Plantation & Monitoring System', {
    x: 0.8,
    y: 2.0,
    w: 11.5,
    h: 1.65,
    fontSize: 38,
    bold: true,
    color: C.text,
    fontFace: 'Segoe UI'
  });

  s.addText(
    'Source Control • CI/CD Automation • IoT Ingestion • Serverless & Local Runtimes • Observability & Alerting',
    {
      x: 0.8,
      y: 3.85,
      w: 11.2,
      h: 0.5,
      fontSize: 16,
      color: C.sky,
      fontFace: 'Segoe UI'
    }
  );

  // 4 Key Pillar Pills at Bottom
  const pillars = [
    { label: 'Version Control', sub: 'Git & Monorepo Hygiene', color: C.emerald },
    { label: 'Automated QA', sub: 'TSC + 13 API Tests + Vite', color: C.sky },
    { label: 'Hybrid Deploy', sub: 'Node 24 + Vercel Serverless', color: C.indigo },
    { label: 'Observability', sub: 'WS + SMS/ntfy + Email Alerts', color: C.amber }
  ];
  pillars.forEach((p, idx) => {
    const px = 0.8 + idx * 3.0;
    addCard(s, {
      x: px,
      y: 5.05,
      w: 2.75,
      h: 1.35,
      title: p.label,
      body: p.sub,
      accent: p.color
    });
  });

  s.addText('Platform: plantz  |  Runtime: Node.js 24 + React 19 + SQLite', {
    x: 0.8,
    y: 6.85,
    w: 11.5,
    h: 0.3,
    fontSize: 11,
    color: C.dim,
    fontFace: 'Segoe UI'
  });
}

// =========================================================================
// SLIDE 2: SYSTEM OVERVIEW & WHY DEVOPS FOR PLANTATION MONITORING
// =========================================================================
{
  const s = pptx.addSlide();
  addSlideShell(
    s,
    '1. System Overview & Why DevOps Matters',
    'Connecting physical forestry, nursery operations, and IoT sensors with reliable software delivery',
    2
  );

  addCard(s, {
    x: 0.6,
    y: 1.4,
    w: 5.9,
    h: 2.55,
    title: 'Operational Challenges in Forestry & Nurseries',
    accent: C.rose,
    body:
      '• Delayed Drought Detection: Manual field rounds miss sudden root-zone moisture drops.\n' +
      '• Fragmented Sensor Hardware: ESP32, LoRaWAN, and MQTT nodes lack unified authentication.\n' +
      '• Scaling Plant Counts: Large nurseries (50x50 plots / 1,000+ plants) need fast state sync.\n' +
      '• Offline Gaps: Field sites without IoT sensors still require rapid leaf health diagnostics.'
  });

  addCard(s, {
    x: 6.8,
    y: 1.4,
    w: 5.9,
    h: 2.55,
    title: 'How DevOps Solves These in plantz',
    accent: C.emerald,
    body:
      '• Reproducible Builds: Locked TypeScript + Vite + Node 24 dependencies across environments.\n' +
      '• Automated Verification: Single-command integration test suite covers APIs, DB, and IDE.\n' +
      '• Zero-Downtime Observability: WebSocket telemetry + automated cooldown alert engine.\n' +
      '• Multi-Environment Delivery: Runs locally with full hardware/IDE support or on Vercel cloud.'
  });

  addCard(s, {
    x: 0.6,
    y: 4.25,
    w: 12.1,
    h: 2.45,
    title: 'Core DevOps Lifecycle Mapped to plantz',
    accent: C.sky,
    body:
      '1. PLAN & CODE: Modular React UI (client/src) + Express/SQLite API (server/src) + Python/Java IDE scripts.\n' +
      '2. BUILD & TEST: TypeScript check (tsc --noEmit) -> Vite production bundle -> Node native test suite.\n' +
      '3. RELEASE & DEPLOY: Git commits pushed cleanly (.gitignore excludes DB/artifacts) -> Vercel serverless or Node daemon.\n' +
      '4. OPERATE & MONITOR: Live IoT simulator/hardware ingest -> Alert rules -> Phone SMS/ntfy & SMTP/Resend Email dispatch.'
  });
}

// =========================================================================
// SLIDE 3: 4-LAYER SYSTEM ARCHITECTURE
// =========================================================================
{
  const s = pptx.addSlide();
  addSlideShell(
    s,
    '2. End-to-End 4-Layer Architecture',
    'Modular separation of Edge Hardware, API Services, Embedded Persistence, and Responsive UI',
    3
  );

  const layers = [
    {
      title: 'Layer 1: Edge & IoT Ingestion',
      color: C.sky,
      items:
        '• ESP32 / Arduino (C++), Raspberry Pi (Python), LoRaWAN & MQTT Gateways\n' +
        '• Authenticated HTTP endpoint: POST /api/iot/ingest with per-device x-api-key\n' +
        '• Built-in Virtual Sensor Simulator & Anomaly Lab (Drought, Frost, Heatwave, pH)'
    },
    {
      title: 'Layer 2: Application & Automation Engine',
      color: C.emerald,
      items:
        '• Node.js 24 + Express 4 REST API & WebSocket Server (/ws)\n' +
        '• Real-Time Alert Evaluator with Cooldown Deduplication & Auto-Irrigation Tasks\n' +
        '• Sandboxed Python 3 & Java 17 Script IDE Runner (SYLVAGUARD_API_URL bridge)\n' +
        '• Phone Packet Builder (ntfy, WhatsApp, Twilio, Fast2SMS) & Email Engine (Nodemailer/Resend)'
    },
    {
      title: 'Layer 3: Embedded Persistence & Serverless Adapter',
      color: C.indigo,
      items:
        '• Native Node SQLite (node:sqlite DatabaseSync) with WAL journaling & foreign keys\n' +
        '• 14 Relational Tables: sites, trees, farm_plants, crop_profiles, iot_devices, sensor_readings,\n' +
        '  alert_rules, alerts, user_profiles, map_tabs, plant_scans, sms_messages, email_messages\n' +
        '• Environment-aware DB path: server/data/ locally vs. /tmp/plantz.db on Vercel'
    },
    {
      title: 'Layer 4: Presentation & Field UI',
      color: C.amber,
      items:
        '• React 19 + TypeScript + Tailwind CSS v4 + Recharts + Mobile PWA Manifest\n' +
        '• 50x50 Numbered-Dot Plant Arrangement Map with cursor hover inspector & stored tabs\n' +
        '• No-IoT Canvas Spectral Photo Health AI (20+ Crop & 12 House Plant profiles)'
    }
  ];

  layers.forEach((l, i) => {
    addCard(s, {
      x: 0.6,
      y: 1.3 + i * 1.38,
      w: 12.1,
      h: 1.24,
      title: l.title,
      body: l.items,
      accent: l.color
    });
  });
}

// =========================================================================
// SLIDE 4: SOURCE CONTROL & REPOSITORY HYGIENE
// =========================================================================
{
  const s = pptx.addSlide();
  addSlideShell(
    s,
    '3. Source Control & Repository Hygiene',
    'Clean multi-package structure, lockfiles, and strict ignore rules for deterministic builds',
    4
  );

  // Left: Repository Tree Card
  addCard(s, {
    x: 0.6,
    y: 1.4,
    w: 5.8,
    h: 5.25,
    title: 'Project Directory Structure',
    accent: C.emerald,
    body:
      'fod/\n' +
      '├── api/index.js          # Vercel Serverless ESM entry\n' +
      '├── client/               # Vite + React + TS frontend\n' +
      '│   ├── public/manifest.json\n' +
      '│   ├── src/components/   # Modular UI views\n' +
      '│   └── package-lock.json # Locked frontend deps\n' +
      '├── server/               # Express + WebSocket + SQLite\n' +
      '│   ├── src/              # db, alerts, sms, email, ideRunner\n' +
      '│   ├── tests/api.test.js # End-to-end integration tests\n' +
      '│   └── package-lock.json # Locked backend deps\n' +
      '├── scripts/              # dev.mjs & generate-ppt.mjs\n' +
      '├── vercel.json           # Build & rewrite orchestration\n' +
      '└── .gitignore            # Excludes secrets, DB & artifacts'
  });

  // Right Top: Git Hygiene
  addCard(s, {
    x: 6.7,
    y: 1.4,
    w: 6.0,
    h: 2.45,
    title: 'What .gitignore Protects',
    accent: C.amber,
    body:
      '• Dependency Trees: node_modules/, client/node_modules/, server/node_modules/\n' +
      '• Build Outputs: client/dist/ and .vercel/ (regenerated cleanly on CI/Vercel)\n' +
      '• Runtime State & Secrets: *.db, *.db-wal, *.db-shm, server/data/, .env, *.log\n' +
      '• Result: Lightweight, conflict-free Git history (44 tracked source files)'
  });

  // Right Bottom: Git Workflow
  addCard(s, {
    x: 6.7,
    y: 4.15,
    w: 6.0,
    h: 2.5,
    title: 'Git Branching & Release Discipline',
    accent: C.sky,
    body:
      '• Default Branch: main holds verified, buildable production state.\n' +
      '• Atomic Commits: Feature commits (backend + UI + tests) followed by brand/config commits.\n' +
      '• Engines Pinning: package.json pins "node": "24.x" and "type": "module" so native\n' +
      '  node:sqlite and ESM imports behave identically on Windows and Vercel Linux.'
  });
}

// =========================================================================
// SLIDE 5: CI/CD QUALITY GATES & BUILD PIPELINE (WITH CHART)
// =========================================================================
{
  const s = pptx.addSlide();
  addSlideShell(
    s,
    '4. Build, Automated Testing & Quality Gates',
    'Every change passes TypeScript checking, full-stack API integration tests, and Vite bundling',
    5
  );

  // Pipeline Stages Table
  s.addTable(
    [
      [
        { text: 'Stage', options: { bold: true, color: C.bg, fill: C.emerald } },
        { text: 'Command', options: { bold: true, color: C.bg, fill: C.emerald } },
        { text: 'What It Validates', options: { bold: true, color: C.bg, fill: C.emerald } }
      ],
      [
        { text: '1. Static Type Check', options: { color: C.text, fill: C.card } },
        { text: 'tsc -p client/tsconfig.json --noEmit', options: { color: C.sky, fill: C.card } },
        { text: 'Strict TS props, API contracts & state types', options: { color: C.muted, fill: C.card } }
      ],
      [
        { text: '2. Integration Suite', options: { color: C.text, fill: C.cardAlt } },
        { text: 'npm test (node:test)', options: { color: C.sky, fill: C.cardAlt } },
        { text: '13 scenarios: DB, IoT auth, alerts, IDE, SMS, Email', options: { color: C.muted, fill: C.cardAlt } }
      ],
      [
        { text: '3. Production Bundle', options: { color: C.text, fill: C.card } },
        { text: 'npm run build (vite build)', options: { color: C.sky, fill: C.card } },
        { text: '2,021 modules -> minified HTML/CSS/JS (~235 kB gz)', options: { color: C.muted, fill: C.card } }
      ],
      [
        { text: '4. Live Smoke Probe', options: { color: C.text, fill: C.cardAlt } },
        { text: 'GET / & GET /api/health', options: { color: C.sky, fill: C.cardAlt } },
        { text: 'HTTP 200 HTML + JSON API health verification', options: { color: C.muted, fill: C.cardAlt } }
      ]
    ],
    {
      x: 0.6,
      y: 1.4,
      w: 7.1,
      h: 3.1,
      fontSize: 10.5,
      border: { pt: 1, color: C.border },
      colW: [1.8, 2.5, 2.8]
    }
  );

  // Embedded Bar Chart: Test & Pipeline Coverage by Domain
  s.addChart(
    pptx.ChartType.bar,
    [
      {
        name: 'Verified Checks',
        labels: ['IoT & Alerts', 'Nursery & Map', 'Profiles & Tasks', 'Python/Java IDE', 'SMS & Email'],
        values: [4, 4, 3, 2, 3]
      }
    ],
    {
      x: 7.95,
      y: 1.4,
      w: 4.8,
      h: 3.3,
      barDir: 'col',
      chartColors: [C.emerald],
      showTitle: true,
      title: 'Automated Integration Coverage',
      titleColor: C.text,
      titleFontSize: 12,
      catAxisLabelColor: C.muted,
      catAxisLabelFontSize: 9,
      valAxisLabelColor: C.muted,
      valAxisLabelFontSize: 9,
      valGridLine: { color: C.border },
      showLegend: false,
      plotArea: { fill: { color: C.card } }
    }
  );

  addCard(s, {
    x: 0.6,
    y: 4.9,
    w: 12.15,
    h: 1.85,
    title: 'Isolated Ephemeral Test Databases',
    accent: C.indigo,
    body:
      '• Each test run provisions a temporary SQLite database in os.tmpdir() (plantz-test-*.db) and binds an ephemeral localhost port (listen(0)).\n' +
      '• Ensures zero pollution of production data in server/data/, validates API key rejection (HTTP 401), verifies WebSocket alert event\n' +
      '  emission, executes real Python 3 and Java 17 scripts, and tears down cleanly in ~5 seconds.'
  });
}

// =========================================================================
// SLIDE 6: HYBRID DEPLOYMENT TOPOLOGY (LOCAL VS VERCEL SERVERLESS)
// =========================================================================
{
  const s = pptx.addSlide();
  addSlideShell(
    s,
    '5. Hybrid Deployment: Local Edge vs. Vercel Cloud',
    'Designing one codebase that adapts seamlessly to persistent edge servers and stateless cloud functions',
    6
  );

  s.addTable(
    [
      [
        { text: 'Capability', options: { bold: true, color: C.bg, fill: C.sky } },
        { text: 'Local / Edge Server (npm start)', options: { bold: true, color: C.bg, fill: C.sky } },
        { text: 'Vercel Serverless (vercel.json)', options: { bold: true, color: C.bg, fill: C.sky } }
      ],
      [
        { text: 'Entry Point', options: { bold: true, color: C.text, fill: C.card } },
        { text: 'server/src/index.js (HTTP + WS)', options: { color: C.muted, fill: C.card } },
        { text: 'api/index.js (Serverless Handler)', options: { color: C.muted, fill: C.card } }
      ],
      [
        { text: 'Frontend Hosting', options: { bold: true, color: C.text, fill: C.cardAlt } },
        { text: 'Express static from client/dist', options: { color: C.muted, fill: C.cardAlt } },
        { text: 'Global Vercel CDN (client/dist)', options: { color: C.muted, fill: C.cardAlt } }
      ],
      [
        { text: 'SQLite Storage', options: { bold: true, color: C.text, fill: C.card } },
        { text: 'Persistent disk: server/data/*.db', options: { color: C.emerald, fill: C.card } },
        { text: 'Ephemeral /tmp/plantz.db per cold start', options: { color: C.amber, fill: C.card } }
      ],
      [
        { text: 'Real-Time Updates', options: { bold: true, color: C.text, fill: C.cardAlt } },
        { text: 'Persistent WebSocket (/ws) + Simulator', options: { color: C.emerald, fill: C.cardAlt } },
        { text: 'Automatic 15s HTTP polling fallback', options: { color: C.sky, fill: C.cardAlt } }
      ],
      [
        { text: 'Python / Java IDE', options: { bold: true, color: C.text, fill: C.card } },
        { text: 'Native Python 3.12 & JDK 17 execution', options: { color: C.emerald, fill: C.card } },
        { text: 'Requires external worker / container', options: { color: C.amber, fill: C.card } }
      ]
    ],
    {
      x: 0.6,
      y: 1.4,
      w: 12.1,
      h: 3.6,
      fontSize: 11,
      border: { pt: 1, color: C.border },
      colW: [2.5, 4.8, 4.8]
    }
  );

  addCard(s, {
    x: 0.6,
    y: 5.25,
    w: 12.1,
    h: 1.45,
    title: 'Vercel Routing & Runtime Configuration (vercel.json)',
    accent: C.emerald,
    body:
      '• installCommand: npm --prefix server install && npm --prefix client install  |  buildCommand: npm --prefix client run build\n' +
      '• Rewrites: /api/(.*) -> /api/index.js (Express serverless adapter) and /(.*) -> /index.html (React SPA fallback).'
  });
}

// =========================================================================
// SLIDE 7: IOT CONNECTIVITY, SECURITY & SPATIAL ARRANGEMENT
// =========================================================================
{
  const s = pptx.addSlide();
  addSlideShell(
    s,
    '6. IoT Provisioning, Security & 50x50 Spatial Mapping',
    'Securing physical sensor telemetry and mapping up to 2,500 arranged plants per site tab',
    7
  );

  addCard(s, {
    x: 0.6,
    y: 1.4,
    w: 5.9,
    h: 2.55,
    title: 'Device Provisioning & API Key Auth',
    accent: C.sky,
    body:
      '• Every IoT node (ESP32, LoRaWAN, MQTT-Bridge) receives a unique\n' +
      '  crypto-generated key (sg_key_...).\n' +
      '• POST /api/iot/ingest validates x-api-key + numeric telemetry fields\n' +
      '  (rejects unauthorized requests with HTTP 401).\n' +
      '• Auto-generates copy-ready ESP32 C++, Python, and cURL code.'
  });

  addCard(s, {
    x: 6.8,
    y: 1.4,
    w: 5.9,
    h: 2.55,
    title: '50x50 Numbered-Dot Map & Multi-Tab Storage',
    accent: C.emerald,
    body:
      '• Sites & Maps stores multiple layout tabs in SQLite (map_tabs).\n' +
      '• Supports up to 50x50 grids (2,500 numbered plant dots) with O(1) lookup.\n' +
      '• Cursor hover shows live plant species, tag, row/col, health, moisture,\n' +
      '  and temperature; clicking edits plots or opens Tree Passports.'
  });

  addCard(s, {
    x: 0.6,
    y: 4.25,
    w: 12.1,
    h: 2.4,
    title: 'Programmable Automation: In-App Python 3 & Java 17 IDE',
    accent: C.indigo,
    body:
      '• Operators write and execute real Python or Java control loops directly from the browser.\n' +
      '• The backend injects SYLVAGUARD_API_URL, compiles Java via javac / runs Python in an isolated temp directory with a 12s timeout.\n' +
      '• Scripts poll GET /api/iot/devices, evaluate crop moisture & temperature deficits, and call POST /api/iot/devices/:id/water.'
  });
}

// =========================================================================
// SLIDE 8: OBSERVABILITY, ALERT ENGINE & MULTI-CHANNEL DISPATCH
// =========================================================================
{
  const s = pptx.addSlide();
  addSlideShell(
    s,
    '7. Observability, Alert Rules & Multi-Channel Dispatch',
    'Closed-loop monitoring from sensor ingestion to automated phone, email, and field work orders',
    8
  );

  const flow = [
    {
      title: '1. Telemetry Ingest',
      body: 'Soil Moisture %\nAir & Soil Temp °C\nHumidity %, Soil pH\nLight Lux & Battery %',
      color: C.sky
    },
    {
      title: '2. Rules & Cooldown',
      body: 'Configurable < / > rules\nDeduplication window\nSeverity: Info, Warning,\nCritical thresholds',
      color: C.amber
    },
    {
      title: '3. Auto-Remediation',
      body: 'Broadcasts WebSocket\nCreates Irrigation Task\nUpdates Device Status\nLogs Audit Trail',
      color: C.emerald
    },
    {
      title: '4. Phone & Email',
      body: 'Compact/JSON Packets\nntfy.sh Push / WhatsApp\nFast2SMS / Twilio / GSM\nSMTP / Resend Email',
      color: C.rose
    }
  ];

  flow.forEach((f, idx) => {
    addCard(s, {
      x: 0.6 + idx * 3.1,
      y: 1.45,
      w: 2.85,
      h: 2.55,
      title: f.title,
      body: f.body,
      accent: f.color
    });
  });

  addCard(s, {
    x: 0.6,
    y: 4.3,
    w: 12.1,
    h: 2.35,
    title: 'Sample Structured Data Packet & Delivery Resilience',
    accent: C.teal,
    body:
      '• Compact Phone Packet: [PLANTZ PKT-CA8503] IOT PKT | SG-NODE-01 (Western Ghats Ridge) | Moist:41.2% | Temp:26.6C | pH:6.37 | Batt:93.3%\n' +
      '• Honest Delivery States: Server tracks sent_twilio, sent_fast2sms, sent_ntfy_push, sent_smtp, sent_resend, or queued_native_app.\n' +
      '• Zero-cost Field Fallbacks: Pre-filled WhatsApp (+91 auto-formatted), native SMS/mailto links, and free ntfy.sh mobile push.'
  });
}

// =========================================================================
// SLIDE 9: ANALYTICS, CROP PROFILES & NO-IOT PHOTO HEALTH AI
// =========================================================================
{
  const s = pptx.addSlide();
  addSlideShell(
    s,
    '8. Data Analytics, Adaptive Watering & No-IoT Photo AI',
    'Precision irrigation across 20+ crop/house-plant profiles and offline computer-vision diagnostics',
    9
  );

  // Embedded Doughnut / Pie Chart of Plant Profile Categories
  s.addChart(
    pptx.ChartType.doughnut,
    [
      {
        name: 'Plant Profiles',
        labels: ['House Plants (12)', 'Forestry & Timber (3)', 'Crops & Herbs (3)', 'Orchard & Agro (2)'],
        values: [12, 3, 3, 2]
      }
    ],
    {
      x: 0.6,
      y: 1.4,
      w: 5.2,
      h: 3.6,
      chartColors: [C.emerald, C.sky, C.amber, C.indigo],
      showTitle: true,
      title: '20 Seeded Crop & House Plant Profiles',
      titleColor: C.text,
      titleFontSize: 12,
      showLegend: true,
      legendPos: 'b',
      legendColor: C.muted,
      legendFontSize: 10
    }
  );

  addCard(s, {
    x: 6.1,
    y: 1.4,
    w: 6.6,
    h: 2.35,
    title: 'Climate-Adaptive Water Engine & Nursery Matrix',
    accent: C.sky,
    body:
      '• Scales farm/nursery inventory dynamically (1–1,000 plants) with per-plant moisture.\n' +
      '• Computes deficit + temperature heat-multiplier + soil drainage factor to output exact\n' +
      '  liters/plant, total farm liters, and recommended drip irrigation minutes.'
  });

  addCard(s, {
    x: 6.1,
    y: 4.0,
    w: 6.6,
    h: 2.65,
    title: 'No-IoT Fallback: Browser Spectral Photo Health AI',
    accent: C.emerald,
    body:
      '• Works offline on mobile camera or uploaded leaf photos with zero IoT hardware.\n' +
      '• HTML5 Canvas extracts chlorophyll green, chlorosis yellow, necrosis brown & brightness.\n' +
      '• Diagnoses nutrient/water stress, scores health (0–100), gives house-plant or crop care\n' +
      '  tips, and stores longitudinal photo scan history in SQLite.'
  });
}

// =========================================================================
// SLIDE 10: PRODUCTION DEVOPS ROADMAP & SUMMARY
// =========================================================================
{
  const s = pptx.addSlide();
  addSlideShell(
    s,
    '9. Production Scaling Roadmap & Key Takeaways',
    'Transitioning from single-node / serverless prototype to enterprise-grade forestry telemetry',
    10
  );

  addCard(s, {
    x: 0.6,
    y: 1.4,
    w: 6.0,
    h: 3.35,
    title: 'Next-Stage Production DevOps Upgrades',
    accent: C.indigo,
    body:
      '• Managed Cloud Database: Migrate /tmp SQLite to PostgreSQL / TimescaleDB (Neon/Supabase) for persistent serverless state & time-series compression.\n' +
      '• GitHub Actions CI/CD: Run tsc, npm test, and auto-deploy main to Vercel.\n' +
      '• Containerized Edge Broker: Docker Compose with Mosquitto MQTT broker + Python/Java runner containers.\n' +
      '• External Observability: Export Prometheus metrics & Grafana fleet dashboards.'
  });

  addCard(s, {
    x: 6.9,
    y: 1.4,
    w: 5.8,
    h: 3.35,
    title: 'Quick Developer & Operator Commands',
    accent: C.emerald,
    body:
      '# 1. Verify TypeScript & Integration Tests\n' +
      'npm test\n\n' +
      '# 2. Build Production Frontend Bundle\n' +
      'npm run build\n\n' +
      '# 3. Start Full-Stack Server (HTTP + WebSocket)\n' +
      'npm start\n\n' +
      '# 4. Deploy to Vercel Serverless\n' +
      'npx vercel deploy --prod'
  });

  addCard(s, {
    x: 0.6,
    y: 5.05,
    w: 12.1,
    h: 1.55,
    title: 'Summary',
    accent: C.amber,
    body:
      'plantz combines modern DevOps automation (Git hygiene, automated API/IDE testing, hybrid Node/Vercel deployment) with practical\n' +
      'agritech operations (50x50 arrangement maps, nursery moisture scaling, adaptive irrigation, SMS/Email packets, and no-IoT Photo AI).'
  });
}

await pptx.writeFile({ fileName: outPath });
console.log('PPTX_CREATED:', outPath);
