import React from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
  PieChart,
  Pie,
  Cell,
  ComposedChart,
  Line,
  Area
} from 'recharts';
import { BarChart3, Leaf, CloudRain, Trees } from 'lucide-react';
import type { AnalyticsData } from '../types';

interface AnalyticsViewProps {
  analytics: AnalyticsData | null;
}

const PIE_COLORS = ['#10b981', '#f59e0b', '#f43f5e', '#38bdf8', '#a78bfa'];

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({ analytics }) => {
  if (!analytics) {
    return (
      <div className="py-20 text-center text-sm text-slate-400">
        Loading plantation & environmental analytics...
      </div>
    );
  }

  const envData = analytics.hourlyEnvTrend.map((pt) => ({
    hour: pt.hour_bucket.slice(11, 16),
    moisture: pt.soil_moisture_pct,
    temp: pt.air_temp_c,
    rainfall: pt.rainfall_mm,
    ph: pt.soil_ph
  }));

  const totalCarbonKg = analytics.speciesBreakdown.reduce(
    (sum, s) => sum + s.total_carbon_kg,
    0
  );

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-2xl border border-emerald-500/20 bg-gradient-to-r from-emerald-950/50 via-slate-900 to-teal-950/40 p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-emerald-500/20 p-2.5 text-emerald-400">
            <BarChart3 className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-base font-bold text-white">
              Environmental Data Visualization & Carbon Intelligence
            </h2>
            <p className="text-xs text-slate-400">
              Allometric carbon sequestration estimates, microclimate trends & species survival insights
            </p>
          </div>
        </div>
        <div className="rounded-xl border border-emerald-500/30 bg-slate-950/70 px-4 py-2 text-right">
          <div className="text-[11px] text-slate-400">Cumulative Carbon Captured</div>
          <div className="text-lg font-bold text-emerald-400">
            {totalCarbonKg.toFixed(1)} kg CO₂ ({(totalCarbonKg / 1000).toFixed(3)} t)
          </div>
        </div>
      </div>

      {/* Row 1: Microclimate Correlation + Health Distribution */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2 mb-1">
            <CloudRain className="w-4 h-4 text-sky-400" />
            48-Hour Rainfall vs. Soil Moisture & Air Temperature
          </h3>
          <p className="text-xs text-slate-400 mb-4">
            Hourly aggregated sensor readings across all active plantation zones
          </p>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={envData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="hour" tick={{ fill: '#94a3b8', fontSize: 10 }} />
                <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#334155',
                    borderRadius: '10px',
                    fontSize: '12px'
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar
                  dataKey="rainfall"
                  name="Rainfall (mm)"
                  fill="#38bdf8"
                  radius={[4, 4, 0, 0]}
                />
                <Area
                  type="monotone"
                  dataKey="moisture"
                  name="Soil Moisture (%)"
                  fill="#06b6d4"
                  fillOpacity={0.18}
                  stroke="#06b6d4"
                  strokeWidth={2}
                />
                <Line
                  type="monotone"
                  dataKey="temp"
                  name="Air Temp (°C)"
                  stroke="#f59e0b"
                  strokeWidth={2}
                  dot={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 flex flex-col">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2 mb-1">
            <Leaf className="w-4 h-4 text-emerald-400" />
            Tree Health & Survival Stage
          </h3>
          <p className="text-xs text-slate-400 mb-3">Current health distribution across tagged trees</p>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={analytics.healthBreakdown}
                  dataKey="count"
                  nameKey="health_status"
                  innerRadius={52}
                  outerRadius={80}
                  paddingAngle={4}
                >
                  {analytics.healthBreakdown.map((entry, idx) => (
                    <Cell
                      key={entry.health_status}
                      fill={
                        entry.health_status === 'healthy'
                          ? '#10b981'
                          : entry.health_status === 'needs_attention'
                          ? '#f59e0b'
                          : '#f43f5e'
                      }
                    />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#334155',
                    borderRadius: '10px',
                    fontSize: '12px'
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-auto pt-3 border-t border-slate-800 grid grid-cols-2 gap-2 text-xs">
            {analytics.stageBreakdown.map((st, i) => (
              <div
                key={st.survival_stage}
                className="flex items-center justify-between rounded-lg bg-slate-950/70 px-2.5 py-1.5"
              >
                <span className="text-slate-400">{st.survival_stage}</span>
                <span className="font-bold" style={{ color: PIE_COLORS[i % PIE_COLORS.length] }}>
                  {st.count}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Row 2: Carbon Sequestration by Species & Site Comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2 mb-1">
            <Trees className="w-4 h-4 text-emerald-400" />
            CO₂ Sequestration by Species (kg)
          </h3>
          <p className="text-xs text-slate-400 mb-4">Top carbon-capturing native species</p>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={analytics.speciesBreakdown.slice(0, 10)}
                layout="vertical"
                margin={{ left: 20 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis type="number" tick={{ fill: '#94a3b8', fontSize: 11 }} />
                <YAxis
                  dataKey="species"
                  type="category"
                  width={115}
                  tick={{ fill: '#cbd5e1', fontSize: 11 }}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#334155',
                    borderRadius: '10px',
                    fontSize: '12px'
                  }}
                />
                <Bar
                  dataKey="total_carbon_kg"
                  name="CO₂ Captured (kg)"
                  fill="#10b981"
                  radius={[0, 6, 6, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
          <h3 className="text-sm font-semibold text-white mb-1">
            Plantation Site Performance Comparison
          </h3>
          <p className="text-xs text-slate-400 mb-4">
            Carbon captured (kg) and average health score by zone
          </p>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.siteComparison}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="site_name" tick={{ fill: '#94a3b8', fontSize: 11 }} />
                <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#334155',
                    borderRadius: '10px',
                    fontSize: '12px'
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="carbon_kg" name="Carbon (kg)" fill="#14b8a6" radius={[6, 6, 0, 0]} />
                <Bar dataKey="avg_health" name="Avg Health Score" fill="#38bdf8" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};
