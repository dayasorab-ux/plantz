import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createDatabase } from '../src/db.js';
import { createSimulator } from '../src/simulator.js';
import { createApp } from '../src/app.js';

function startTestServer() {
  const tmpDb = path.join(os.tmpdir(), `sylvaguard-test-${Date.now()}.db`);
  const db = createDatabase(tmpDb);
  const events = [];
  const broadcast = (evt) => events.push(evt);
  const simulator = createSimulator(db, broadcast, { serverless: true });
  const app = createApp({ db, simulator, broadcast });
  const server = http.createServer(app);

  return new Promise((resolve) => {
    server.listen(0, () => {
      const addr = server.address();
      resolve({
        baseUrl: `http://127.0.0.1:${addr.port}`,
        db,
        events,
        close: () => {
          server.close();
          db.close();
          try {
            fs.unlinkSync(tmpDb);
          } catch {
            // ignore
          }
        }
      });
    });
  });
}

test('plantz API: seeding, tree CRUD, IoT ingest, alert trigger, analytics & CSV', async () => {
  const ctx = await startTestServer();
  try {
    // 1. Dashboard summary
    const sumRes = await fetch(`${ctx.baseUrl}/api/dashboard/summary`);
    assert.equal(sumRes.status, 200);
    const sum = await sumRes.json();
    assert.equal(sum.trees.total_trees, 18);
    assert.equal(sum.devices.total_devices, 6);

    // 2. Register a new tree & log growth
    const createTreeRes = await fetch(`${ctx.baseUrl}/api/trees`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tag_id: 'TR-TEST-01',
        common_name: 'Peepal Fig',
        scientific_name: 'Ficus religiosa',
        site_id: 1,
        height_cm: 120,
        trunk_diameter_cm: 3.1
      })
    });
    assert.equal(createTreeRes.status, 201);
    const createdTree = await createTreeRes.json();

    const growthRes = await fetch(`${ctx.baseUrl}/api/trees/${createdTree.id}/growth`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        height_cm: 155,
        trunk_diameter_cm: 4.5,
        health_score: 96
      })
    });
    assert.equal(growthRes.status, 201);
    const updatedTree = await growthRes.json();
    assert.equal(updatedTree.height_cm, 155);

    // 3. Provision IoT device & test auth failure + valid ingest triggering critical drought alert
    const devRes = await fetch(`${ctx.baseUrl}/api/iot/devices`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        device_id: 'SG-TEST-NODE',
        name: 'Test Probe',
        site_id: 2,
        protocol: 'HTTP/REST'
      })
    });
    assert.equal(devRes.status, 201);
    const dev = await devRes.json();
    assert.ok(dev.api_key.startsWith('sg_key_'));

    // Reject missing/bad key
    const badIngest = await fetch(`${ctx.baseUrl}/api/iot/ingest`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': 'wrong' },
      body: JSON.stringify({
        device_id: 'SG-TEST-NODE',
        soil_moisture_pct: 40,
        air_temp_c: 25,
        humidity_pct: 60
      })
    });
    assert.equal(badIngest.status, 401);

    // Valid critical drought ingest -> triggers alert + WS broadcast
    const okIngest = await fetch(`${ctx.baseUrl}/api/iot/ingest`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': dev.api_key },
      body: JSON.stringify({
        device_id: 'SG-TEST-NODE',
        soil_moisture_pct: 14.5,
        air_temp_c: 29.0,
        humidity_pct: 42.0,
        soil_ph: 6.4
      })
    });
    assert.equal(okIngest.status, 201);
    const ingestData = await okIngest.json();
    assert.equal(ingestData.accepted, true);
    assert.ok(ingestData.alerts_triggered >= 1);
    assert.ok(ctx.events.some((e) => e.type === 'alert:new'));

    // Acknowledge & resolve the triggered alert
    const alertId = ingestData.alerts[0].id;
    const ackRes = await fetch(`${ctx.baseUrl}/api/alerts/${alertId}/acknowledge`, {
      method: 'PATCH'
    });
    assert.equal(ackRes.status, 200);
    const resRes = await fetch(`${ctx.baseUrl}/api/alerts/${alertId}/resolve`, {
      method: 'PATCH'
    });
    assert.equal(resRes.status, 200);
    const resolvedAlert = await resRes.json();
    assert.equal(resolvedAlert.status, 'resolved');

    // 4. Analytics & CSV export
    const anRes = await fetch(`${ctx.baseUrl}/api/analytics`);
    assert.equal(anRes.status, 200);
    const analytics = await anRes.json();
    assert.ok(analytics.speciesBreakdown.length > 0);

    const csvRes = await fetch(`${ctx.baseUrl}/api/export/trees`);
    assert.equal(csvRes.status, 200);
    const csvText = await csvRes.text();
    assert.ok(csvText.includes('TR-TEST-01'));

    // 5. Crop & House Plant profiles + climate-adaptive watering calculation
    const profRes = await fetch(`${ctx.baseUrl}/api/crop-profiles`);
    assert.equal(profRes.status, 200);
    const profiles = await profRes.json();
    assert.ok(profiles.length >= 20);
    const housePlants = profiles.filter((p) => p.category === 'House Plant');
    assert.ok(housePlants.length >= 12);

    const calcRes = await fetch(`${ctx.baseUrl}/api/irrigation/calculate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        crop_profile_id: profiles[0].id,
        moisture_pct: 24,
        temperature_c: 36,
        plant_count: 50
      })
    });
    assert.equal(calcRes.status, 200);
    const calcPlan = await calcRes.json();
    assert.equal(calcPlan.plant_count, 50);
    assert.ok(calcPlan.water_per_plant_liters > 0);
    assert.ok(calcPlan.total_water_liters > calcPlan.water_per_plant_liters);

    // 6. Farm / Nursery plant batch scaling & watering
    const resizeUp = await fetch(`${ctx.baseUrl}/api/farm-plants/resize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ target_count: 42, crop_profile_id: profiles[0].id })
    });
    assert.equal(resizeUp.status, 200);
    const upData = await resizeUp.json();
    assert.equal(upData.summary.total_plants, 42);

    const resizeDown = await fetch(`${ctx.baseUrl}/api/farm-plants/resize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ target_count: 30 })
    });
    assert.equal(resizeDown.status, 200);
    const downData = await resizeDown.json();
    assert.equal(downData.summary.total_plants, 30);

    const waterDry = await fetch(`${ctx.baseUrl}/api/farm-plants/water`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ only_dry: false })
    });
    assert.equal(waterDry.status, 200);
    const waterData = await waterDry.json();
    assert.equal(waterData.watered_count, 30);

    // 7. In-app Python & Java IDE script execution connecting to live IoT devices
    const tplRes = await fetch(`${ctx.baseUrl}/api/ide/templates`);
    assert.equal(tplRes.status, 200);
    const templates = await tplRes.json();

    const pyRun = await fetch(`${ctx.baseUrl}/api/ide/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ language: 'python', code: templates.python })
    });
    assert.equal(pyRun.status, 200);
    const pyOut = await pyRun.json();
    assert.equal(pyOut.exitCode, 0, pyOut.stderr);
    assert.ok(pyOut.stdout.includes('plantz IoT devices'));

    const javaRun = await fetch(`${ctx.baseUrl}/api/ide/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ language: 'java', code: templates.java })
    });
    assert.equal(javaRun.status, 200);
    const javaOut = await javaRun.json();
    assert.equal(javaOut.exitCode, 0, javaOut.stderr);
    assert.ok(javaOut.stdout.includes('Connected to plantz IoT Fleet!'));

    // 8. No-IoT Plant Picture Health Analyzer
    const visionRes = await fetch(`${ctx.baseUrl}/api/vision/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        plant_name: 'Backyard Mango',
        crop_profile_id: profiles[0].id,
        green_ratio: 0.21,
        yellow_ratio: 0.28,
        brown_ratio: 0.14,
        symptoms: 'wilting edges'
      })
    });
    assert.equal(visionRes.status, 201);
    const scan = await visionRes.json();
    assert.ok(scan.health_score < 80);
    assert.ok(scan.tips.length >= 2);

    // 9. User / Operator Profiles
    const createProfRes = await fetch(`${ctx.baseUrl}/api/profiles`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Test Agronomist',
        role: 'Nursery Lead',
        organization: 'Green Valley Farm',
        set_active: true
      })
    });
    assert.equal(createProfRes.status, 201);
    const createdProf = await createProfRes.json();
    assert.equal(createdProf.is_active, 1);

    const listProfRes = await fetch(`${ctx.baseUrl}/api/profiles`);
    const profList = await listProfRes.json();
    assert.ok(profList.some((p) => p.name === 'Test Agronomist' && p.is_active === 1));

    // 10. Persistent Multi-Tab Plant Arrangement Maps
    const createTabRes = await fetch(`${ctx.baseUrl}/api/map-tabs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Nursery Bench 7',
        site_id: 1,
        layout_mode: 'grid',
        rows_count: 3,
        cols_count: 4,
        arrangement: [{ slot_index: 0, row: 0, col: 0, label: 'Neem Sapling', tag_id: 'N-01' }]
      })
    });
    assert.equal(createTabRes.status, 201);
    const createdTab = await createTabRes.json();
    assert.equal(createdTab.arrangement.length, 1);

    const patchTabRes = await fetch(`${ctx.baseUrl}/api/map-tabs/${createdTab.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        arrangement: [
          { slot_index: 0, row: 0, col: 0, label: 'Neem Sapling', tag_id: 'N-01' },
          { slot_index: 1, row: 0, col: 1, label: 'Teak Sapling', tag_id: 'T-02' }
        ]
      })
    });
    assert.equal(patchTabRes.status, 200);
    const updatedTab = await patchTabRes.json();
    assert.equal(updatedTab.arrangement.length, 2);

    // 11. 50x50 Grid limit enforcement & House Plant Photo Health AI
    const maxGridRes = await fetch(`${ctx.baseUrl}/api/map-tabs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Max 50x50 Farm Grid',
        site_id: 1,
        layout_mode: 'grid',
        rows_count: 80,
        cols_count: 65,
        arrangement: []
      })
    });
    assert.equal(maxGridRes.status, 201);
    const maxGrid = await maxGridRes.json();
    assert.equal(maxGrid.rows_count, 50);
    assert.equal(maxGrid.cols_count, 50);

    const monstera = housePlants.find((p) => p.name.includes('Monstera'));
    assert.ok(monstera);
    const houseVisionRes = await fetch(`${ctx.baseUrl}/api/vision/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        plant_name: monstera.name,
        crop_profile_id: monstera.id,
        green_ratio: 0.55,
        yellow_ratio: 0.05,
        brown_ratio: 0.04
      })
    });
    assert.equal(houseVisionRes.status, 201);
    const houseScan = await houseVisionRes.json();
    assert.ok(houseScan.tips.some((t) => t.includes('House Plant Tip')));

    // 12. Phone Number Direct Data Message Packet System
    const subRes = await fetch(`${ctx.baseUrl}/api/sms/subscribers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        label: 'QA Field Phone',
        phone_number: '+919900112233',
        channel: 'sms',
        packet_format: 'compact'
      })
    });
    assert.equal(subRes.status, 201);

    const previewRes = await fetch(`${ctx.baseUrl}/api/sms/preview-packet`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        source_type: 'iot_device',
        device_id: 'SG-NODE-01',
        packet_format: 'json'
      })
    });
    assert.equal(previewRes.status, 200);
    const prevPkt = await previewRes.json();
    assert.ok(prevPkt.payload.packet_id.startsWith('PKT-'));

    const sendSmsRes = await fetch(`${ctx.baseUrl}/api/sms/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        phone_number: '+919900112233',
        recipient_label: 'QA Field Phone',
        source_type: 'iot_device',
        device_id: 'SG-NODE-01',
        packet_format: 'compact'
      })
    });
    assert.equal(sendSmsRes.status, 201);
    const sentSms = await sendSmsRes.json();
    assert.ok(sentSms.message_packet.includes('PLANTZ'));
    assert.ok(sentSms.sms_uri.startsWith('sms:+919900112233'));

    const smsLogs = await (await fetch(`${ctx.baseUrl}/api/sms/logs`)).json();
    assert.ok(smsLogs.some((m) => m.phone_number === '+919900112233'));

    // 13. Email User & Telemetry Report Dispatch
    const emailRes = await fetch(`${ctx.baseUrl}/api/email/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        to_email: 'qa-farmer@example.com',
        recipient_name: 'QA Farmer',
        subject: 'Plantation Report',
        source_type: 'iot_device',
        device_id: 'SG-NODE-01'
      })
    });
    assert.equal(emailRes.status, 201);
    const sentEmail = await emailRes.json();
    assert.ok(sentEmail.mailto_uri.startsWith('mailto:qa-farmer%40example.com'));

    const emailLogs = await (await fetch(`${ctx.baseUrl}/api/email/logs`)).json();
    assert.ok(emailLogs.some((e) => e.to_email === 'qa-farmer@example.com'));

    // 14. Botanical Data API (GBIF + Wikipedia + PlantNet/Plant.id Config & Identify)
    const botCfgRes = await fetch(`${ctx.baseUrl}/api/botanical/config`);
    assert.equal(botCfgRes.status, 200);
    const botCfg = await botCfgRes.json();
    assert.equal(botCfg.provider, 'gbif_keyless');

    const lookupRes = await fetch(
      `${ctx.baseUrl}/api/botanical/lookup?q=${encodeURIComponent('Monstera deliciosa')}`
    );
    assert.equal(lookupRes.status, 200);
    const lookupData = await lookupRes.json();
    assert.equal(lookupData.matched, true);
    assert.equal(lookupData.family, 'Araceae');

    const identifyRes = await fetch(`${ctx.baseUrl}/api/botanical/identify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ hint_name: 'Monstera Deliciosa', organ: 'leaf' })
    });
    assert.equal(identifyRes.status, 200);
    const idData = await identifyRes.json();
    assert.equal(idData.identified, true);
    assert.ok(idData.matched_profile && idData.matched_profile.name.includes('Monstera'));

    // 15. Demo Mode vs Normal Mode & Simulator toggle persistence
    const simOff = await (
      await fetch(`${ctx.baseUrl}/api/iot/simulator`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: false })
      })
    ).json();
    assert.equal(simOff.running, false);
    assert.equal(simOff.mode, 'normal');

    const simState = await (await fetch(`${ctx.baseUrl}/api/iot/simulator`)).json();
    assert.equal(simState.running, false);
    assert.equal(simState.mode, 'normal');

    // Simulation tick and anomaly must be blocked in Normal Mode
    const blockedTickRes = await fetch(`${ctx.baseUrl}/api/iot/simulator`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'tick' })
    });
    assert.equal(blockedTickRes.status, 409);

    const blockedAnomalyRes = await fetch(`${ctx.baseUrl}/api/iot/simulate-anomaly`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ device_id: 'SG-NODE-01', anomaly_type: 'drought' })
    });
    assert.equal(blockedAnomalyRes.status, 409);

    // Saved Normal Mode persists across fresh simulator instantiation
    const restartedSim = createSimulator(ctx.db, null, { serverless: true });
    assert.equal(restartedSim.status().mode, 'normal');
    assert.equal(restartedSim.status().running, false);

    // Switch back to Demo Mode via /api/system/mode
    const demoRes = await fetch(`${ctx.baseUrl}/api/system/mode`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'demo' })
    });
    assert.equal(demoRes.status, 200);
    const demoMode = await demoRes.json();
    assert.equal(demoMode.mode, 'demo');
    assert.equal(demoMode.running, true);

    // Profile PATCH with empty preferred_site_id should safely coerce to null
    const patchProfRes = await fetch(`${ctx.baseUrl}/api/profiles/${createdProf.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ preferred_site_id: '' })
    });
    assert.equal(patchProfRes.status, 200);
    const patchedProf = await patchProfRes.json();
    assert.equal(patchedProf.preferred_site_id, null);
  } finally {
    ctx.close();
  }
});
