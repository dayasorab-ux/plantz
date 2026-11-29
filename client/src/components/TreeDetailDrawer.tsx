import React, { useEffect, useState } from 'react';
import {
  X,
  Droplets,
  Ruler,
  Leaf,
  Radio,
  Calendar,
  QrCode,
  CheckCircle2
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid
} from 'recharts';
import { api } from '../api';
import type { TreeDetail } from '../types';

interface TreeDetailDrawerProps {
  treeId: number | null;
  onClose: () => void;
  onUpdated: () => void;
}

export const TreeDetailDrawer: React.FC<TreeDetailDrawerProps> = ({
  treeId,
  onClose,
  onUpdated
}) => {
  const [detail, setDetail] = useState<TreeDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [waterLiters, setWaterLiters] = useState('12');
  const [careNotes, setCareNotes] = useState('');
  const [newHeight, setNewHeight] = useState('');
  const [newDiameter, setNewDiameter] = useState('');
  const [newScore, setNewScore] = useState('90');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    if (!treeId) return;
    setLoading(true);
    setFeedback('');
    api
      .getTreeDetail(treeId)
      .then((d) => {
        setDetail(d);
        setNewHeight(String(d.height_cm));
        setNewDiameter(String(d.trunk_diameter_cm));
        setNewScore(String(d.health_score));
      })
      .finally(() => setLoading(false));
  }, [treeId]);

  if (!treeId) return null;

  const handleWater = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    setSaving(true);
    try {
      await api.logTreeCare(detail.id, {
        action_type: 'watering',
        water_liters: Number(waterLiters),
        notes: careNotes || 'Routine irrigation logged from Tree Passport'
      });
      setCareNotes('');
      setFeedback('Watering care log recorded.');
      const refreshed = await api.getTreeDetail(detail.id);
      setDetail(refreshed);
      onUpdated();
    } finally {
      setSaving(false);
    }
  };

  const handleGrowth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    setSaving(true);
    try {
      await api.logTreeGrowth(detail.id, {
        height_cm: Number(newHeight),
        trunk_diameter_cm: Number(newDiameter),
        health_score: Number(newScore),
        notes: 'Field biometric update'
      });
      setFeedback('Biometric growth measurement saved & carbon recalculated.');
      const refreshed = await api.getTreeDetail(detail.id);
      setDetail(refreshed);
      onUpdated();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs">
      <div className="w-full max-w-xl h-full overflow-y-auto border-l border-slate-800 bg-slate-950 p-6 shadow-2xl">
        <div className="flex items-start justify-between border-b border-slate-800 pb-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-400">
              <QrCode className="w-3.5 h-3.5" />
              {detail?.tag_id || 'Loading...'}
            </span>
            <h2 className="mt-1.5 text-xl font-bold text-white">
              {detail?.common_name || 'Tree Passport'}
            </h2>
            <p className="text-xs italic text-slate-400">
              {detail?.scientific_name} • {detail?.site_name} ({detail?.zone_label})
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {loading || !detail ? (
          <div className="py-16 text-center text-sm text-slate-400">
            Loading tree passport & telemetry...
          </div>
        ) : (
          <div className="mt-5 space-y-6">
            {feedback && (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                {feedback}
              </div>
            )}

            {/* Biometric KPI Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
                <div className="text-[11px] text-slate-400">Health Score</div>
                <div className="mt-1 text-lg font-bold text-emerald-400">
                  {detail.health_score}/100
                </div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
                <div className="text-[11px] text-slate-400">Height</div>
                <div className="mt-1 text-lg font-bold text-white">
                  {detail.height_cm} cm
                </div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
                <div className="text-[11px] text-slate-400">Trunk Dia.</div>
                <div className="mt-1 text-lg font-bold text-white">
                  {detail.trunk_diameter_cm} cm
                </div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
                <div className="text-[11px] text-slate-400">CO₂ Captured</div>
                <div className="mt-1 text-lg font-bold text-teal-300">
                  {detail.carbon_sequestration_kg} kg
                </div>
              </div>
            </div>

            {/* Metadata & IoT link */}
            <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3.5 text-xs text-slate-300 grid grid-cols-2 gap-2.5">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-slate-400" />
                <span>Planted: {detail.planted_date}</span>
              </div>
              <div className="flex items-center gap-2">
                <Leaf className="w-4 h-4 text-emerald-400" />
                <span>Stage: {detail.survival_stage}</span>
              </div>
              <div className="flex items-center gap-2">
                <Radio className="w-4 h-4 text-sky-400" />
                <span>IoT Node: {detail.iot_device_id || 'Unassigned'}</span>
              </div>
              <div className="flex items-center gap-2">
                <Droplets className="w-4 h-4 text-cyan-400" />
                <span>
                  Last Watered:{' '}
                  {detail.last_watered_at
                    ? new Date(detail.last_watered_at).toLocaleDateString()
                    : '—'}
                </span>
              </div>
            </div>

            {/* Growth Trajectory Chart */}
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
                Biometric Height Growth (cm)
              </h4>
              <div className="h-44">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={detail.growth_logs.map((g) => ({
                      date: g.recorded_at.slice(0, 10),
                      height: g.height_cm,
                      score: g.health_score
                    }))}
                  >
                    <defs>
                      <linearGradient id="heightGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="date" tick={{ fill: '#94a3b8', fontSize: 10 }} />
                    <YAxis tick={{ fill: '#94a3b8', fontSize: 10 }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        borderColor: '#334155',
                        borderRadius: '8px',
                        fontSize: '12px'
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="height"
                      stroke="#10b981"
                      fill="url(#heightGrad)"
                      strokeWidth={2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Forms: Quick Water & Log Growth */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <form
                onSubmit={handleWater}
                className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-3"
              >
                <h4 className="text-xs font-semibold text-cyan-300 flex items-center gap-1.5">
                  <Droplets className="w-3.5 h-3.5" /> Log Irrigation / Care
                </h4>
                <div>
                  <label className="text-[11px] text-slate-400">Water (Liters)</label>
                  <input
                    type="number"
                    value={waterLiters}
                    onChange={(e) => setWaterLiters(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-slate-400">Notes</label>
                  <input
                    type="text"
                    value={careNotes}
                    onChange={(e) => setCareNotes(e.target.value)}
                    placeholder="e.g., Drip flush + mulch"
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                  />
                </div>
                <button
                  disabled={saving}
                  className="w-full rounded-lg bg-cyan-600 hover:bg-cyan-500 py-1.5 text-xs font-semibold text-white transition"
                >
                  Record Watering
                </button>
              </form>

              <form
                onSubmit={handleGrowth}
                className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-2.5"
              >
                <h4 className="text-xs font-semibold text-emerald-300 flex items-center gap-1.5">
                  <Ruler className="w-3.5 h-3.5" /> Update Biometrics
                </h4>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[11px] text-slate-400">Height (cm)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={newHeight}
                      onChange={(e) => setNewHeight(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-400">Dia (cm)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={newDiameter}
                      onChange={(e) => setNewDiameter(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-white"
                    />
                  </div>
                </div>
                <div>
                  <label className="text-[11px] text-slate-400">Health Score (0-100)</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={newScore}
                    onChange={(e) => setNewScore(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-white"
                  />
                </div>
                <button
                  disabled={saving}
                  className="w-full rounded-lg bg-emerald-600 hover:bg-emerald-500 py-1.5 text-xs font-semibold text-white transition"
                >
                  Save Measurement
                </button>
              </form>
            </div>

            {/* Care History */}
            <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                Recent Care & Field Logs
              </h4>
              {detail.care_logs.length === 0 ? (
                <p className="text-xs text-slate-500">No care logs recorded yet.</p>
              ) : (
                <div className="space-y-2">
                  {detail.care_logs.map((c) => (
                    <div
                      key={c.id}
                      className="flex items-center justify-between rounded-lg bg-slate-950/80 px-3 py-2 text-xs"
                    >
                      <div>
                        <span className="font-medium text-cyan-300 capitalize">
                          {c.action_type}
                        </span>
                        {c.water_liters > 0 && (
                          <span className="text-slate-400"> ({c.water_liters}L)</span>
                        )}
                        <div className="text-slate-400">{c.notes}</div>
                      </div>
                      <span className="text-[11px] text-slate-500">
                        {new Date(c.performed_at).toLocaleDateString()}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
