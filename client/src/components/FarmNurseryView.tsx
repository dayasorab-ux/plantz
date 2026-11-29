import React, { useEffect, useState } from 'react';
import {
  Sprout,
  Droplets,
  Plus,
  Minus,
  Trash2,
  Sliders,
  CheckCircle2,
  Filter
} from 'lucide-react';
import { api } from '../api';
import type { CropProfile, FarmPlantsResponse, Site } from '../types';

interface FarmNurseryViewProps {
  profiles: CropProfile[];
  sites: Site[];
  onRefreshGlobal: () => void;
}

export const FarmNurseryView: React.FC<FarmNurseryViewProps> = ({
  profiles,
  sites,
  onRefreshGlobal
}) => {
  const [data, setData] = useState<FarmPlantsResponse | null>(null);
  const [targetCount, setTargetCount] = useState<number>(24);
  const [selectedProfileId, setSelectedProfileId] = useState<number>(
    profiles[0]?.id || 1
  );
  const [selectedSiteId, setSelectedSiteId] = useState<number>(sites[0]?.id || 1);
  const [zoneName, setZoneName] = useState('Nursery Bay A');
  const [filterMode, setFilterMode] = useState<'all' | 'dry' | 'optimal' | 'saturated'>('all');
  const [banner, setBanner] = useState('');
  const [busy, setBusy] = useState(false);

  const loadFarm = async () => {
    const res = await api.getFarmPlants();
    setData(res);
    setTargetCount(res.summary.total_plants);
  };

  useEffect(() => {
    loadFarm();
  }, []);

  useEffect(() => {
    if (profiles.length > 0 && !profiles.find((p) => p.id === selectedProfileId)) {
      setSelectedProfileId(profiles[0].id);
    }
  }, [profiles]);

  const handleResize = async (newCount: number) => {
    const clamped = Math.max(0, Math.min(1000, newCount));
    setBusy(true);
    try {
      const res = await api.resizeFarmPlants({
        target_count: clamped,
        crop_profile_id: selectedProfileId,
        site_id: selectedSiteId,
        row_zone: zoneName
      });
      setData(res);
      setTargetCount(res.summary.total_plants);
      setBanner(`Farm/Nursery plant count updated to ${res.summary.total_plants} plants.`);
    } finally {
      setBusy(false);
    }
  };

  const handleAddBatch = async (count: number) => {
    setBusy(true);
    try {
      const res = await api.addFarmPlants({
        count,
        crop_profile_id: selectedProfileId,
        site_id: selectedSiteId,
        row_zone: zoneName
      });
      setData(res);
      setTargetCount(res.summary.total_plants);
      setBanner(`Added ${count} plant(s) to ${zoneName}.`);
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveOne = async (id: number) => {
    const res = await api.removeFarmPlant(id);
    setData(res);
    setTargetCount(res.summary.total_plants);
  };

  const handleWater = async (opts: { plant_ids?: number[]; only_dry?: boolean }) => {
    setBusy(true);
    try {
      const res = await api.waterFarmPlants({ ...opts, use_adaptive: true });
      setData(res);
      setBanner(
        `Irrigated ${res.watered_count ?? 0} plant(s) using ${res.total_liters ?? 0}L adaptive volume.`
      );
      onRefreshGlobal();
    } finally {
      setBusy(false);
    }
  };

  const plants = data?.plants || [];
  const filteredPlants = plants.filter((p) => {
    const min = p.optimal_moisture_min ?? 35;
    const max = p.optimal_moisture_max ?? 65;
    if (filterMode === 'dry') return p.moisture_pct < min;
    if (filterMode === 'saturated') return p.moisture_pct > max;
    if (filterMode === 'optimal') return p.moisture_pct >= min && p.moisture_pct <= max;
    return true;
  });

  const visibleLimit = 120;
  const displayedPlants = filteredPlants.slice(0, visibleLimit);

  return (
    <div className="space-y-5">
      {/* Farm & Nursery Count Selector */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-emerald-500/20 p-2.5 text-emerald-400">
              <Sprout className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">
                Large Farm & Nursery Plant Moisture Matrix
              </h2>
              <p className="text-xs text-slate-400">
                Select any plant count (1–1,000), add or remove plants dynamically, and monitor or irrigate by moisture level.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              disabled={busy || (data?.summary.dry_count ?? 0) === 0}
              onClick={() => handleWater({ only_dry: true })}
              className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-40 px-3.5 py-2 text-xs font-semibold text-white transition"
            >
              <Droplets className="w-4 h-4" />
              Water Dry Plants ({data?.summary.dry_count ?? 0})
            </button>
            <button
              disabled={busy || plants.length === 0}
              onClick={() => handleWater({ only_dry: false })}
              className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-950/40 hover:bg-cyan-900/50 px-3.5 py-2 text-xs font-semibold text-cyan-200 transition"
            >
              Water All ({plants.length})
            </button>
          </div>
        </div>

        {/* Plant Count Control Bar */}
        <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-3.5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
          <div>
            <label className="text-[11px] font-medium text-slate-400 flex items-center gap-1.5">
              <Sliders className="w-3.5 h-3.5 text-emerald-400" />
              Select Number of Plants ({targetCount})
            </label>
            <div className="mt-1.5 flex items-center gap-2">
              <input
                type="range"
                min={1}
                max={300}
                value={Math.min(300, targetCount)}
                onChange={(e) => setTargetCount(Number(e.target.value))}
                className="flex-1 accent-emerald-500"
              />
              <input
                type="number"
                min={0}
                max={1000}
                value={targetCount}
                onChange={(e) => setTargetCount(Number(e.target.value))}
                className="w-20 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-bold text-white text-center"
              />
            </div>
          </div>

          <div>
            <label className="text-[11px] text-slate-400">Crop Profile for New Plants</label>
            <select
              value={selectedProfileId}
              onChange={(e) => setSelectedProfileId(Number(e.target.value))}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-white"
            >
              {profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-[11px] text-slate-400">Zone / Nursery Bay</label>
            <input
              value={zoneName}
              onChange={(e) => setZoneName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-white"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              disabled={busy}
              onClick={() => handleResize(targetCount)}
              className="flex-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-2 text-xs font-semibold text-white transition"
            >
              Apply Count
            </button>
            <button
              disabled={busy}
              onClick={() => handleAddBatch(1)}
              className="inline-flex items-center gap-0.5 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 px-2.5 py-2 text-xs text-emerald-300"
              title="Add 1 plant"
            >
              <Plus className="w-3.5 h-3.5" />1
            </button>
            <button
              disabled={busy}
              onClick={() => handleAddBatch(10)}
              className="inline-flex items-center gap-0.5 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 px-2.5 py-2 text-xs text-emerald-300"
              title="Add 10 plants"
            >
              <Plus className="w-3.5 h-3.5" />10
            </button>
            <button
              disabled={busy || plants.length === 0}
              onClick={() => handleResize(Math.max(0, plants.length - 5))}
              className="inline-flex items-center gap-0.5 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 px-2.5 py-2 text-xs text-rose-300"
              title="Remove 5 plants"
            >
              <Minus className="w-3.5 h-3.5" />5
            </button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 px-3.5 py-2.5">
            <div className="text-[11px] text-slate-400">Selected Plants</div>
            <div className="text-lg font-bold text-white">{data?.summary.total_plants ?? 0}</div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 px-3.5 py-2.5">
            <div className="text-[11px] text-slate-400">Avg Soil Moisture</div>
            <div className="text-lg font-bold text-cyan-300">
              {data?.summary.avg_moisture_pct ?? 0}%
            </div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 px-3.5 py-2.5">
            <div className="text-[11px] text-slate-400">Needs Water (Dry)</div>
            <div className="text-lg font-bold text-amber-400">{data?.summary.dry_count ?? 0}</div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 px-3.5 py-2.5">
            <div className="text-[11px] text-slate-400">Optimal Hydration</div>
            <div className="text-lg font-bold text-emerald-400">
              {data?.summary.optimal_count ?? 0}
            </div>
          </div>
        </div>
      </div>

      {banner && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            {banner}
          </span>
          <button onClick={() => setBanner('')} className="text-emerald-400 hover:text-white">
            Dismiss
          </button>
        </div>
      )}

      {/* Filter Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900 p-1">
          <Filter className="w-3.5 h-3.5 text-slate-400 ml-2 mr-1" />
          {(['all', 'dry', 'optimal', 'saturated'] as const).map((m) => (
            <button
              key={m}
              onClick={() => setFilterMode(m)}
              className={`rounded-lg px-3 py-1 text-xs font-medium capitalize transition ${
                filterMode === m
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
        {filteredPlants.length > visibleLimit && (
          <span className="text-xs text-slate-400">
            Showing first {visibleLimit} of {filteredPlants.length} plants for fast rendering
          </span>
        )}
      </div>

      {/* Responsive Plant Moisture Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3">
        {displayedPlants.map((p) => {
          const min = p.optimal_moisture_min ?? 35;
          const max = p.optimal_moisture_max ?? 65;
          const isDry = p.moisture_pct < min;
          const isWet = p.moisture_pct > max;
          const barColor = isDry
            ? 'bg-amber-500'
            : isWet
            ? 'bg-sky-400'
            : 'bg-emerald-500';

          return (
            <div
              key={p.id}
              className={`rounded-xl border p-3.5 flex flex-col justify-between gap-2.5 transition ${
                isDry
                  ? 'border-amber-500/40 bg-amber-950/15'
                  : 'border-slate-800 bg-slate-900/70'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white truncate">
                    {p.plant_code} • {p.name}
                  </div>
                  <div className="text-[11px] text-slate-400 truncate">
                    {p.crop_name || 'Standard'} • {p.row_zone}
                  </div>
                </div>
                <button
                  onClick={() => handleRemoveOne(p.id)}
                  className="p-1 text-slate-500 hover:text-rose-400 shrink-0"
                  title="Remove plant"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="text-slate-400">Moisture Level</span>
                  <span
                    className={`font-bold ${
                      isDry ? 'text-amber-300' : isWet ? 'text-sky-300' : 'text-emerald-400'
                    }`}
                  >
                    {p.moisture_pct}%{' '}
                    <span className="text-[10px] font-normal text-slate-500">
                      (target {min}-{max}%)
                    </span>
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${barColor}`}
                    style={{ width: `${Math.min(100, Math.max(4, p.moisture_pct))}%` }}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between pt-1 text-[11px]">
                <span className="text-slate-400">
                  {p.temp_c}°C {p.iot_device_id ? `• ${p.iot_device_id}` : ''}
                </span>
                <button
                  onClick={() => handleWater({ plant_ids: [p.id] })}
                  className="inline-flex items-center gap-1 rounded-lg bg-cyan-600/25 hover:bg-cyan-600/40 px-2.5 py-1 font-medium text-cyan-200 transition"
                >
                  <Droplets className="w-3 h-3" /> Water
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
