import React, { useState } from 'react';
import {
  Search,
  Plus,
  Download,
  TreeDeciduous,
  Radio,
  Eye
} from 'lucide-react';
import { api } from '../api';
import type { IoTDevice, Site, Tree } from '../types';

interface TreesViewProps {
  trees: Tree[];
  sites: Site[];
  devices: IoTDevice[];
  onSelectTree: (tree: Tree) => void;
  onRefresh: () => void;
}

export const TreesView: React.FC<TreesViewProps> = ({
  trees,
  sites,
  devices,
  onSelectTree,
  onRefresh
}) => {
  const [search, setSearch] = useState('');
  const [siteFilter, setSiteFilter] = useState<string>('all');
  const [healthFilter, setHealthFilter] = useState<string>('all');
  const [showAdd, setShowAdd] = useState(false);

  const [tagId, setTagId] = useState(`TR-${1020 + trees.length}`);
  const [commonName, setCommonName] = useState('');
  const [scientificName, setScientificName] = useState('');
  const [siteId, setSiteId] = useState<number>(sites[0]?.id || 1);
  const [zoneLabel, setZoneLabel] = useState('North Sector');
  const [heightCm, setHeightCm] = useState('85');
  const [deviceId, setDeviceId] = useState('');
  const [formError, setFormError] = useState('');

  const filtered = trees.filter((t) => {
    if (siteFilter !== 'all' && String(t.site_id) !== siteFilter) return false;
    if (healthFilter !== 'all' && t.health_status !== healthFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        t.tag_id.toLowerCase().includes(q) ||
        t.common_name.toLowerCase().includes(q) ||
        t.scientific_name.toLowerCase().includes(q) ||
        t.zone_label.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleAddTree = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    try {
      await api.createTree({
        tag_id: tagId,
        common_name: commonName,
        scientific_name: scientificName,
        site_id: siteId || sites[0]?.id || 1,
        zone_label: zoneLabel,
        height_cm: Number(heightCm),
        iot_device_id: deviceId || null
      });
      setShowAdd(false);
      setCommonName('');
      setScientificName('');
      setTagId(`TR-${1021 + trees.length}`);
      onRefresh();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to register tree.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-52 max-w-xs">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tag, species, zone..."
              className="w-full rounded-xl border border-slate-700 bg-slate-950 pl-9 pr-3 py-2 text-xs text-white focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <select
            value={siteFilter}
            onChange={(e) => setSiteFilter(e.target.value)}
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200"
          >
            <option value="all">All Plantation Sites</option>
            {sites.map((s) => (
              <option key={s.id} value={String(s.id)}>
                {s.name}
              </option>
            ))}
          </select>

          <select
            value={healthFilter}
            onChange={(e) => setHealthFilter(e.target.value)}
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200"
          >
            <option value="all">All Health Statuses</option>
            <option value="healthy">Healthy</option>
            <option value="needs_attention">Needs Attention</option>
            <option value="critical">Critical</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <a
            href="/api/export/trees"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-950 hover:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-200"
          >
            <Download className="w-3.5 h-3.5 text-emerald-400" />
            Export CSV
          </a>
          <button
            onClick={() => setShowAdd(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-white"
          >
            <Plus className="w-4 h-4" />
            Plant / Register Tree
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 bg-slate-950/70 text-[11px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-4 py-3">Tag ID</th>
                <th className="px-4 py-3">Species</th>
                <th className="px-4 py-3">Site & Zone</th>
                <th className="px-4 py-3">Health</th>
                <th className="px-4 py-3">Biometrics</th>
                <th className="px-4 py-3">CO₂ (kg)</th>
                <th className="px-4 py-3">IoT Node</th>
                <th className="px-4 py-3 text-right">Passport</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {filtered.map((t) => (
                <tr
                  key={t.id}
                  onClick={() => onSelectTree(t)}
                  className="hover:bg-slate-800/40 cursor-pointer transition"
                >
                  <td className="px-4 py-3 font-semibold text-emerald-400">
                    <span className="inline-flex items-center gap-1.5">
                      <TreeDeciduous className="w-3.5 h-3.5" />
                      {t.tag_id}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-white">{t.common_name}</div>
                    <div className="text-[11px] italic text-slate-500">{t.scientific_name}</div>
                  </td>
                  <td className="px-4 py-3 text-slate-300">
                    <div>{t.site_name}</div>
                    <div className="text-[11px] text-slate-500">{t.zone_label}</div>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${t.health_status === 'healthy'
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : t.health_status === 'needs_attention'
                          ? 'bg-amber-500/15 text-amber-300'
                          : 'bg-rose-500/20 text-rose-300'
                        }`}
                    >
                      {t.health_score}/100
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-300">
                    {t.height_cm} cm • Ø {t.trunk_diameter_cm} cm
                  </td>
                  <td className="px-4 py-3 font-semibold text-teal-300">
                    {t.carbon_sequestration_kg} kg
                  </td>
                  <td className="px-4 py-3">
                    {t.iot_device_id ? (
                      <span className="inline-flex items-center gap-1 text-sky-300">
                        <Radio className="w-3 h-3" /> {t.iot_device_id}
                      </span>
                    ) : (
                      <span className="text-slate-500">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1 text-[11px] text-slate-200 hover:bg-slate-800">
                      <Eye className="w-3 h-3" /> View
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Tree Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleAddTree}
            className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-950 p-6 space-y-3.5 shadow-2xl"
          >
            <h3 className="text-base font-bold text-white">Register New Planted Tree</h3>
            {formError && (
              <div className="rounded-lg border border-rose-500/40 bg-rose-950/30 px-3 py-2 text-xs text-rose-200">
                {formError}
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-slate-400">Tag ID</label>
                <input
                  required
                  value={tagId}
                  onChange={(e) => setTagId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400">Initial Height (cm)</label>
                <input
                  type="number"
                  value={heightCm}
                  onChange={(e) => setHeightCm(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
                />
              </div>
            </div>
            <div>
              <label className="text-xs text-slate-400">Common Name</label>
              <input
                required
                value={commonName}
                onChange={(e) => setCommonName(e.target.value)}
                placeholder="e.g., Peepal Fig"
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="text-xs text-slate-400">Scientific Name</label>
              <input
                value={scientificName}
                onChange={(e) => setScientificName(e.target.value)}
                placeholder="e.g., Ficus religiosa"
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-slate-400">Site</label>
                <select
                  value={siteId}
                  onChange={(e) => setSiteId(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
                >
                  {sites.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs text-slate-400">Zone / Row</label>
                <input
                  value={zoneLabel}
                  onChange={(e) => setZoneLabel(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
                />
              </div>
            </div>
            <div>
              <label className="text-xs text-slate-400">Link IoT Sensor Node (Optional)</label>
              <select
                value={deviceId}
                onChange={(e) => setDeviceId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
              >
                <option value="">None</option>
                {devices.map((d) => (
                  <option key={d.device_id} value={d.device_id}>
                    {d.device_id} — {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="rounded-lg border border-slate-700 px-4 py-2 text-xs text-slate-300"
              >
                Cancel
              </button>
              <button className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-semibold text-white">
                Register Tree
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
