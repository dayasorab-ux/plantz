import React, { useState } from 'react';
import { Radio, TreeDeciduous, ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';
import type { IoTDevice, Site, Tree } from '../types';

interface PlantationMapProps {
  sites: Site[];
  trees: Tree[];
  devices: IoTDevice[];
  selectedSiteId: number | 'all';
  onSelectSite: (siteId: number | 'all') => void;
  onSelectTree: (tree: Tree) => void;
  compact?: boolean;
}

export const PlantationMap: React.FC<PlantationMapProps> = ({
  sites,
  trees,
  devices,
  selectedSiteId,
  onSelectSite,
  onSelectTree,
  compact = false
}) => {
  const [zoom, setZoom] = useState(1);
  const [hoveredTree, setHoveredTree] = useState<Tree | null>(null);
  const [hoveredDevice, setHoveredDevice] = useState<IoTDevice | null>(null);

  const activeSite =
    selectedSiteId === 'all'
      ? sites[0]
      : sites.find((s) => s.id === selectedSiteId) || sites[0];

  const visibleTrees =
    selectedSiteId === 'all'
      ? trees.filter((t) => (activeSite ? t.site_id === activeSite.id : true))
      : trees.filter((t) => t.site_id === selectedSiteId);

  const visibleDevices =
    selectedSiteId === 'all'
      ? devices.filter((d) => (activeSite ? d.site_id === activeSite.id : true))
      : devices.filter((d) => d.site_id === selectedSiteId);

  const healthColor = (status: Tree['health_status']) => {
    if (status === 'healthy') return '#10b981';
    if (status === 'needs_attention') return '#f59e0b';
    return '#f43f5e';
  };

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
            <TreeDeciduous className="w-4 h-4 text-emerald-400" />
            Spatial Plantation & IoT Coverage Map
          </h3>
          {activeSite && (
            <p className="text-xs text-slate-400">
              {activeSite.name} • {activeSite.region} ({activeSite.lat.toFixed(4)}°N,{' '}
              {activeSite.lng.toFixed(4)}°E)
            </p>
          )}
        </div>

        <div className="flex items-center gap-2">
          <select
            value={selectedSiteId === 'all' && activeSite ? activeSite.id : selectedSiteId}
            onChange={(e) => onSelectSite(Number(e.target.value))}
            className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
          >
            {sites.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <div className="flex items-center rounded-lg border border-slate-700 bg-slate-950 p-0.5">
            <button
              onClick={() => setZoom((z) => Math.min(1.8, Number((z + 0.2).toFixed(1))))}
              className="p-1 text-slate-400 hover:text-white"
              title="Zoom in"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setZoom((z) => Math.max(0.8, Number((z - 0.2).toFixed(1))))}
              className="p-1 text-slate-400 hover:text-white"
              title="Zoom out"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setZoom(1)}
              className="p-1 text-slate-400 hover:text-white"
              title="Reset zoom"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      <div
        className={`relative overflow-hidden rounded-xl border border-slate-800 bg-gradient-to-br from-slate-950 via-emerald-950/20 to-slate-950 ${
          compact ? 'h-64' : 'h-96'
        }`}
      >
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="xMidYMid meet"
          className="w-full h-full transition-transform duration-200"
          style={{ transform: `scale(${zoom})`, transformOrigin: 'center center' }}
        >
          {/* Subtle topographic grid */}
          <defs>
            <pattern id="grid" width="10" height="10" patternUnits="userSpaceOnUse">
              <path
                d="M 10 0 L 0 0 0 10"
                fill="none"
                stroke="rgba(148, 163, 184, 0.08)"
                strokeWidth="0.25"
              />
            </pattern>
            <radialGradient id="sensorCoverage" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="rgba(56, 189, 248, 0.18)" />
              <stop offset="100%" stopColor="rgba(56, 189, 248, 0)" />
            </radialGradient>
          </defs>
          <rect width="100" height="100" fill="url(#grid)" />

          {/* Topographic contour lines */}
          <path
            d="M 5 25 Q 35 12, 65 28 T 95 22"
            fill="none"
            stroke="rgba(16, 185, 129, 0.12)"
            strokeWidth="0.4"
            strokeDasharray="1.5 1.5"
          />
          <path
            d="M 8 55 Q 40 44, 72 60 T 94 52"
            fill="none"
            stroke="rgba(16, 185, 129, 0.12)"
            strokeWidth="0.4"
            strokeDasharray="1.5 1.5"
          />
          <path
            d="M 10 82 Q 48 70, 82 86"
            fill="none"
            stroke="rgba(16, 185, 129, 0.12)"
            strokeWidth="0.4"
            strokeDasharray="1.5 1.5"
          />

          {/* IoT sensor nodes & coverage rings */}
          {visibleDevices.map((dev) => {
            const x = dev.map_x ?? 50;
            const y = dev.map_y ?? 50;
            const ringColor =
              dev.status === 'online'
                ? 'rgba(56, 189, 248, 0.35)'
                : 'rgba(245, 158, 11, 0.45)';
            return (
              <g
                key={dev.device_id}
                className="cursor-pointer"
                onMouseEnter={() => setHoveredDevice(dev)}
                onMouseLeave={() => setHoveredDevice(null)}
              >
                <circle cx={x} cy={y} r="15" fill="url(#sensorCoverage)" />
                <circle
                  cx={x}
                  cy={y}
                  r="14"
                  fill="none"
                  stroke={ringColor}
                  strokeWidth="0.35"
                  strokeDasharray="1.2 1.2"
                />
                <rect
                  x={x - 1.8}
                  y={y - 1.8}
                  width="3.6"
                  height="3.6"
                  rx="0.8"
                  fill={dev.status === 'online' ? '#0ea5e9' : '#f59e0b'}
                  stroke="#0f172a"
                  strokeWidth="0.4"
                />
                <text
                  x={x}
                  y={y - 3.2}
                  textAnchor="middle"
                  fontSize="2.3"
                  fill="#7dd3fc"
                  fontWeight="600"
                >
                  {dev.device_id}
                </text>
              </g>
            );
          })}

          {/* Trees */}
          {visibleTrees.map((tree) => {
            const x = tree.map_x ?? 50;
            const y = tree.map_y ?? 50;
            const color = healthColor(tree.health_status);
            const r = Math.max(1.8, Math.min(3.4, (tree.canopy_cm || 100) / 70));
            return (
              <g
                key={tree.id}
                className="cursor-pointer"
                onClick={() => onSelectTree(tree)}
                onMouseEnter={() => setHoveredTree(tree)}
                onMouseLeave={() => setHoveredTree(null)}
              >
                <circle
                  cx={x}
                  cy={y}
                  r={r + 1.1}
                  fill={color}
                  fillOpacity="0.18"
                />
                <circle
                  cx={x}
                  cy={y}
                  r={r}
                  fill={color}
                  stroke="#020617"
                  strokeWidth="0.45"
                />
                <text
                  x={x}
                  y={y + r + 2.8}
                  textAnchor="middle"
                  fontSize="2.1"
                  fill="#cbd5e1"
                >
                  {tree.tag_id}
                </text>
              </g>
            );
          })}
        </svg>

        {/* Floating Tooltip */}
        {(hoveredTree || hoveredDevice) && (
          <div className="pointer-events-none absolute top-3 left-3 rounded-xl border border-slate-700/80 bg-slate-900/95 px-3 py-2 text-xs shadow-xl backdrop-blur">
            {hoveredTree && (
              <div>
                <div className="font-semibold text-white">
                  {hoveredTree.tag_id} — {hoveredTree.common_name}
                </div>
                <div className="text-slate-400">
                  {hoveredTree.zone_label} • Health: {hoveredTree.health_score}/100 •{' '}
                  {hoveredTree.height_cm}cm
                </div>
                <div className="text-emerald-400 mt-0.5">Click to open Tree Passport</div>
              </div>
            )}
            {!hoveredTree && hoveredDevice && (
              <div>
                <div className="font-semibold text-sky-300 flex items-center gap-1.5">
                  <Radio className="w-3.5 h-3.5" />
                  {hoveredDevice.device_id} ({hoveredDevice.status})
                </div>
                <div className="text-slate-300">{hoveredDevice.name}</div>
                <div className="text-slate-400 mt-0.5">
                  Moisture: {hoveredDevice.latest_soil_moisture ?? '—'}% • Temp:{' '}
                  {hoveredDevice.latest_air_temp ?? '—'}°C • Batt: {hoveredDevice.battery_pct}%
                </div>
              </div>
            )}
          </div>
        )}

        {/* Legend */}
        <div className="absolute bottom-2.5 right-2.5 flex flex-wrap items-center gap-3 rounded-lg border border-slate-800 bg-slate-950/90 px-2.5 py-1.5 text-[11px] text-slate-300">
          <span className="flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Healthy
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> Attention
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-500" /> Critical
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-sm bg-sky-500" /> IoT Node
          </span>
        </div>
      </div>
    </div>
  );
};
