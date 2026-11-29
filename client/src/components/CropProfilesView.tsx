import React, { useEffect, useState } from 'react';
import {
  Sprout,
  Thermometer,
  Droplets,
  Plus,
  Trash2,
  Calculator,
  Radio
} from 'lucide-react';
import { api } from '../api';
import type { AdaptiveWaterPlan, CropProfile, IoTDevice } from '../types';

interface CropProfilesViewProps {
  profiles: CropProfile[];
  devices: IoTDevice[];
  onRefresh: () => void;
}

export const CropProfilesView: React.FC<CropProfilesViewProps> = ({
  profiles,
  devices,
  onRefresh
}) => {
  const [selectedProfileId, setSelectedProfileId] = useState<number>(
    profiles[0]?.id || 1
  );
  const [moisture, setMoisture] = useState<number>(28);
  const [temp, setTemp] = useState<number>(33);
  const [plantCount, setPlantCount] = useState<number>(25);
  const [plan, setPlan] = useState<AdaptiveWaterPlan | null>(null);
  const [showAdd, setShowAdd] = useState(false);

  // New crop profile form
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Vegetable Crop');
  const [optMoistMin, setOptMoistMin] = useState('40');
  const [optMoistMax, setOptMoistMax] = useState('65');
  const [optTempMax, setOptTempMax] = useState('32');
  const [baseLiters, setBaseLiters] = useState('3.0');
  const [desc, setDesc] = useState('');

  useEffect(() => {
    if (profiles.length > 0 && !profiles.find((p) => p.id === selectedProfileId)) {
      setSelectedProfileId(profiles[0].id);
    }
  }, [profiles]);

  useEffect(() => {
    if (!selectedProfileId) return;
    api
      .calculateAdaptiveWater({
        crop_profile_id: selectedProfileId,
        moisture_pct: moisture,
        temperature_c: temp,
        plant_count: plantCount
      })
      .then(setPlan);
  }, [selectedProfileId, moisture, temp, plantCount]);

  const pullFromIoT = (devId: string) => {
    const dev = devices.find((d) => d.device_id === devId);
    if (!dev) return;
    if (dev.latest_soil_moisture !== undefined) setMoisture(dev.latest_soil_moisture);
    if (dev.latest_air_temp !== undefined) setTemp(dev.latest_air_temp);
  };

  const handleCreateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.createCropProfile({
      name,
      category,
      optimal_moisture_min: Number(optMoistMin),
      optimal_moisture_max: Number(optMoistMax),
      optimal_temp_max: Number(optTempMax),
      base_water_liters: Number(baseLiters),
      description: desc
    });
    setName('');
    setDesc('');
    setShowAdd(false);
    onRefresh();
  };

  const handleDelete = async (id: number) => {
    await api.deleteCropProfile(id);
    onRefresh();
  };

  return (
    <div className="space-y-6">
      {/* Adaptive Water Calculator */}
      <div className="rounded-2xl border border-cyan-500/25 bg-gradient-to-br from-slate-900 via-slate-900 to-cyan-950/30 p-5 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-cyan-500/20 p-2.5 text-cyan-300">
              <Calculator className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">
                Climate-Adaptive Water Adjustment Engine
              </h2>
              <p className="text-xs text-slate-400">
                Select a plant/crop profile + live temperature & soil moisture to calculate precision irrigation volume.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Radio className="w-4 h-4 text-sky-400 shrink-0" />
            <select
              onChange={(e) => pullFromIoT(e.target.value)}
              defaultValue=""
              className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-200"
            >
              <option value="" disabled>
                Load live IoT sensor...
              </option>
              {devices.map((d) => (
                <option key={d.device_id} value={d.device_id}>
                  {d.device_id} ({d.latest_soil_moisture ?? '—'}% / {d.latest_air_temp ?? '—'}°C)
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div>
            <label className="text-xs text-slate-400">Plant / Crop Profile</label>
            <select
              value={selectedProfileId}
              onChange={(e) => setSelectedProfileId(Number(e.target.value))}
              className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
            >
              {profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.category})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs text-slate-400 flex items-center justify-between">
              <span className="flex items-center gap-1">
                <Droplets className="w-3.5 h-3.5 text-cyan-400" /> Soil Moisture
              </span>
              <span className="font-bold text-cyan-300">{moisture}%</span>
            </label>
            <input
              type="range"
              min={5}
              max={90}
              value={moisture}
              onChange={(e) => setMoisture(Number(e.target.value))}
              className="mt-3 w-full accent-cyan-500"
            />
          </div>

          <div>
            <label className="text-xs text-slate-400 flex items-center justify-between">
              <span className="flex items-center gap-1">
                <Thermometer className="w-3.5 h-3.5 text-amber-400" /> Temperature
              </span>
              <span className="font-bold text-amber-300">{temp}°C</span>
            </label>
            <input
              type="range"
              min={4}
              max={48}
              value={temp}
              onChange={(e) => setTemp(Number(e.target.value))}
              className="mt-3 w-full accent-amber-500"
            />
          </div>

          <div>
            <label className="text-xs text-slate-400">Number of Plants</label>
            <input
              type="number"
              min={1}
              max={5000}
              value={plantCount}
              onChange={(e) => setPlantCount(Math.max(1, Number(e.target.value)))}
              className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-bold text-white"
            />
          </div>
        </div>

        {plan && (
          <div className="rounded-xl border border-slate-800 bg-slate-950/85 p-4 grid grid-cols-2 lg:grid-cols-5 gap-3 items-center">
            <div className="col-span-2 lg:col-span-2">
              <div className="text-[11px] uppercase tracking-wider text-slate-400">
                Irrigation Decision ({plan.crop_name})
              </div>
              <div
                className={`mt-1 text-sm font-bold ${
                  plan.urgency === 'critical'
                    ? 'text-rose-400'
                    : plan.urgency === 'medium'
                    ? 'text-amber-300'
                    : 'text-emerald-400'
                }`}
              >
                {plan.status}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                Optimal range: {plan.optimal_moisture_range[0]}–{plan.optimal_moisture_range[1]}% •
                Deficit: {plan.moisture_deficit_pct}%
              </div>
            </div>

            <div className="rounded-lg bg-slate-900 p-2.5">
              <div className="text-[11px] text-slate-400">Per Plant</div>
              <div className="text-base font-bold text-cyan-300">
                {plan.water_per_plant_liters} L
              </div>
            </div>
            <div className="rounded-lg bg-slate-900 p-2.5">
              <div className="text-[11px] text-slate-400">Total ({plan.plant_count} plants)</div>
              <div className="text-base font-bold text-white">{plan.total_water_liters} L</div>
            </div>
            <div className="rounded-lg bg-slate-900 p-2.5">
              <div className="text-[11px] text-slate-400">Drip Duration</div>
              <div className="text-base font-bold text-emerald-400">
                {plan.recommended_drip_minutes} min
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Crop Profiles Library */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Sprout className="w-4 h-4 text-emerald-400" />
            Multiple Plant & Crop Profiles ({profiles.length})
          </h3>
          <p className="text-xs text-slate-400">
            Species-specific moisture bands, temperature thresholds & water demand baselines
          </p>
        </div>
        <button
          onClick={() => setShowAdd(!showAdd)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-white"
        >
          <Plus className="w-4 h-4" /> Add Crop Profile
        </button>
      </div>

      {showAdd && (
        <form
          onSubmit={handleCreateProfile}
          className="rounded-2xl border border-emerald-500/30 bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3"
        >
          <input
            required
            placeholder="Crop / Plant Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
          />
          <input
            placeholder="Category (e.g., Orchard, Herb)"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
          />
          <input
            type="number"
            step="0.1"
            placeholder="Base Water (L/plant)"
            value={baseLiters}
            onChange={(e) => setBaseLiters(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
          />
          <input
            type="number"
            placeholder="Min Moisture %"
            value={optMoistMin}
            onChange={(e) => setOptMoistMin(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
          />
          <input
            type="number"
            placeholder="Max Moisture %"
            value={optMoistMax}
            onChange={(e) => setOptMoistMax(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
          />
          <input
            type="number"
            placeholder="Max Temp °C"
            value={optTempMax}
            onChange={(e) => setOptTempMax(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
          />
          <input
            placeholder="Notes / Soil Advice"
            value={desc}
            onChange={(e) => setDesc(e.target.value)}
            className="sm:col-span-2 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-300"
            >
              Cancel
            </button>
            <button className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white">
              Save Profile
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {profiles.map((p) => (
          <div
            key={p.id}
            onClick={() => setSelectedProfileId(p.id)}
            className={`cursor-pointer rounded-2xl border p-4 transition ${
              selectedProfileId === p.id
                ? 'border-cyan-500/60 bg-cyan-950/15'
                : 'border-slate-800 bg-slate-900/70 hover:border-slate-700'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-400">
                  {p.category}
                </span>
                <h4 className="mt-1.5 text-sm font-bold text-white">{p.name}</h4>
              </div>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  handleDelete(p.id);
                }}
                className="p-1 text-slate-500 hover:text-rose-400"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
            <p className="mt-1.5 text-xs text-slate-400">{p.description}</p>
            <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-slate-950/70 p-2.5 text-[11px]">
              <div>
                <div className="text-slate-500">Moisture</div>
                <div className="font-semibold text-cyan-300">
                  {p.optimal_moisture_min}–{p.optimal_moisture_max}%
                </div>
              </div>
              <div>
                <div className="text-slate-500">Temp Band</div>
                <div className="font-semibold text-amber-300">
                  {p.optimal_temp_min}–{p.optimal_temp_max}°C
                </div>
              </div>
              <div>
                <div className="text-slate-500">Base Water</div>
                <div className="font-semibold text-emerald-300">{p.base_water_liters} L</div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
