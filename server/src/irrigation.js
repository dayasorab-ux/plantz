import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export function computeAdaptiveWatering({
  profile,
  moisturePct,
  temperatureC,
  plantCount = 1
}) {
  const optMin = profile ? profile.optimal_moisture_min : 35;
  const optMax = profile ? profile.optimal_moisture_max : 65;
  const optTempMax = profile ? profile.optimal_temp_max : 30;
  const baseLiters = profile ? profile.base_water_liters : 3.0;
  const heatMult = profile ? profile.heat_multiplier : 0.08;
  const drainage = profile ? profile.soil_drainage_factor : 1.0;

  const targetMoisture = Number(((optMin + optMax) / 2).toFixed(1));
  const moistureDeficit = Math.max(0, targetMoisture - moisturePct);

  let status = 'Optimal';
  let urgency = 'low';
  let waterPerPlantL = 0;

  if (moisturePct > optMax + 5) {
    status = 'Over-saturated — Hold Irrigation';
    urgency = 'none';
    waterPerPlantL = 0;
  } else if (moisturePct >= optMin && temperatureC <= optTempMax) {
    status = 'Optimal Moisture';
    urgency = 'low';
    waterPerPlantL = Number((baseLiters * 0.25).toFixed(2));
  } else {
    const deficitFactor = moistureDeficit > 0 ? moistureDeficit / 20 : 0.35;
    const tempExcess = Math.max(0, temperatureC - optTempMax);
    const tempFactor = 1 + tempExcess * heatMult;
    waterPerPlantL = Number(
      Math.max(0.2, baseLiters * deficitFactor * tempFactor * drainage).toFixed(2)
    );

    if (moisturePct < optMin - 10) {
      status = 'Critical Dehydration — Immediate Watering';
      urgency = 'critical';
    } else if (moisturePct < optMin) {
      status = 'Below Optimal — Water Recommended';
      urgency = 'medium';
    } else {
      status = 'Heat Compensation Mist/Drip';
      urgency = 'medium';
    }
  }

  const totalWaterL = Number((waterPerPlantL * plantCount).toFixed(2));
  const estimatedMinutes = Math.max(
    0,
    Math.round((waterPerPlantL / 0.35) * (urgency === 'critical' ? 1.2 : 1))
  );

  return {
    crop_name: profile ? profile.name : 'General Plant',
    optimal_moisture_range: [optMin, optMax],
    target_moisture_pct: targetMoisture,
    observed_moisture_pct: moisturePct,
    observed_temp_c: temperatureC,
    moisture_deficit_pct: Number(moistureDeficit.toFixed(1)),
    water_per_plant_liters: waterPerPlantL,
    total_water_liters: totalWaterL,
    plant_count: plantCount,
    recommended_drip_minutes: estimatedMinutes,
    status,
    urgency
  };
}

export function analyzePlantVisuals({
  plantName = 'Plant Specimen',
  profile = null,
  greenRatio,
  yellowRatio,
  brownRatio,
  darkRatio = 0,
  brightness = 0.5,
  symptoms = ''
}) {
  const g = Math.max(0, Math.min(1, Number(greenRatio) || 0));
  const y = Math.max(0, Math.min(1, Number(yellowRatio) || 0));
  const b = Math.max(0, Math.min(1, Number(brownRatio) || 0));
  const d = Math.max(0, Math.min(1, Number(darkRatio) || 0));

  // Weighted health score out of 100
  let score = Math.round(
    Math.max(
      12,
      Math.min(
        99,
        62 + g * 48 - y * 68 - b * 95 - d * 32 + (brightness > 0.25 && brightness < 0.85 ? 4 : -5)
      )
    )
  );

  const issues = [];
  const tips = [];

  if (g >= 0.42 && y < 0.14 && b < 0.1) {
    issues.push('Strong chlorophyll density and healthy leaf turgor.');
    tips.push(
      `Maintain current hydration cycle${
        profile ? ` (${profile.optimal_moisture_min}–${profile.optimal_moisture_max}% target moisture for ${profile.name})` : ''
      }.`
    );
    tips.push('Inspect leaf undersides weekly to catch early aphids or whiteflies.');
  }

  if (y >= 0.14) {
    issues.push(
      `Elevated foliar yellowing / chlorosis (${(y * 100).toFixed(1)}% yellow pixels) — possible nitrogen, iron deficiency, or over-watering.`
    );
    tips.push('Check top 5 cm of soil before watering; avoid standing water around roots.');
    tips.push('Apply balanced organic compost tea or nitrogen-rich seaweed extract.');
  }

  if (b >= 0.1) {
    issues.push(
      `Dry necrotic / scorched leaf tissue detected (${(b * 100).toFixed(1)}% brown pixels) — dehydration stress or fungal leaf spot risk.`
    );
    tips.push(
      `Increase deep root watering (${profile ? `${profile.base_water_liters}L baseline` : '2–4L'}) early morning or late evening.`
    );
    tips.push('Prune severely browned leaves cleanly and apply diluted neem oil spray if spots have yellow halos.');
  }

  if (g < 0.22 && b < 0.15 && y < 0.15) {
    issues.push('Low green canopy coverage in frame — retake closer to sunlit foliage if image was shadowed.');
    tips.push('Ensure plant receives 4–6 hours of filtered morning sunlight and check soil moisture manually by finger test.');
  }

  if (symptoms && symptoms.toLowerCase().includes('wilt')) {
    score = Math.max(15, score - 12);
    issues.push('Reported wilting symptom indicates acute root-zone moisture deficit or heat stress.');
    tips.push('Move potted/nursery plant to partial shade temporarily and soak soil gradually.');
  }

  if (profile && profile.category === 'House Plant') {
    tips.push(
      `House Plant Tip (${profile.name}): Keep in bright indirect light, ensure pot drainage holes are clear, and target ${profile.optimal_moisture_min}–${profile.optimal_moisture_max}% potting-mix moisture (${profile.base_water_liters}L per watering).`
    );
    tips.push('Wipe dust gently off indoor leaves with a damp cloth so light absorption stays high.');
  }

  if (tips.length === 0) {
    tips.push('Keep monitoring soil moisture weekly and rotate potted plants for even light exposure.');
    tips.push('Top-dress soil with organic compost every 6–8 weeks during active growth.');
  }

  const status =
    score >= 80
      ? 'Healthy Foliage'
      : score >= 60
      ? 'Mild Stress / Early Chlorosis'
      : score >= 40
      ? 'Moderate Dehydration / Nutrient Deficit'
      : 'Critical Stress — Immediate Care Needed';

  const diagnosis =
    issues.length > 0
      ? issues[0]
      : 'Visual inspection complete; monitor hydration and light exposure.';

  return {
    plant_name: plantName,
    health_score: score,
    status,
    diagnosis,
    issues,
    tips,
    biomarkers: {
      green_pct: Number((g * 100).toFixed(1)),
      yellow_pct: Number((y * 100).toFixed(1)),
      brown_pct: Number((b * 100).toFixed(1)),
      brightness_pct: Number((brightness * 100).toFixed(1))
    }
  };
}
