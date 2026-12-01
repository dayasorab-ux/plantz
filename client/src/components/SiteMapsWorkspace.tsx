import React, { useEffect, useMemo, useState } from 'react';
import {
  Grid3X3,
  MapPin,
  Plus,
  X,
  Save,
  Copy,
  Edit3,
  Radio,
  Sparkles,
  CheckCircle2,
  Trash2,
  Droplets,
  Thermometer
} from 'lucide-react';
import { api } from '../api';
import type {
  CropProfile,
  IoTDevice,
  MapArrangementCell,
  MapTab,
  Site,
  Tree
} from '../types';
import { PlantationMap } from './PlantationMap';

interface SiteMapsWorkspaceProps {
  sites: Site[];
  trees: Tree[];
  devices: IoTDevice[];
  cropProfiles: CropProfile[];
  onSelectTree: (tree: Tree) => void;
  onRefreshGlobal: () => void;
}

export const SiteMapsWorkspace: React.FC<SiteMapsWorkspaceProps> = ({
  sites,
  trees,
  devices,
  cropProfiles,
  onSelectTree,
  onRefreshGlobal
}) => {
  const [tabs, setTabs] = useState<MapTab[]>([]);
  const [activeTabId, setActiveTabId] = useState<number | null>(null);
  const [showNewTabModal, setShowNewTabModal] = useState(false);
  const [showNewSiteModal, setShowNewSiteModal] = useState(false);
  const [renamingId, setRenamingId] = useState<number | null>(null);
  const [renameText, setRenameText] = useState('');
  const [selectedSlotIndex, setSelectedSlotIndex] = useState<number | null>(null);
  const [hoveredSlotIndex, setHoveredSlotIndex] = useState<number | null>(null);
  const [statusMsg, setStatusMsg] = useState('');
  const [fillCount, setFillCount] = useState(25);
  const [fillProfileId, setFillProfileId] = useState<number>(cropProfiles[0]?.id || 1);
  const [rowsDraft, setRowsDraft] = useState<string>('4');
  const [colsDraft, setColsDraft] = useState<string>('6');

  // New Tab Modal state
  const [newTabTitle, setNewTabTitle] = useState('');
  const [newTabSiteId, setNewTabSiteId] = useState<number>(sites[0]?.id || 1);
  const [newTabMode, setNewTabMode] = useState<'grid' | 'geo'>('grid');
  const [newTabRows, setNewTabRows] = useState(10);
  const [newTabCols, setNewTabCols] = useState(10);

  // Slot Editor state
  const [slotLabel, setSlotLabel] = useState('');
  const [slotTag, setSlotTag] = useState('');
  const [slotHealth, setSlotHealth] = useState<'healthy' | 'needs_attention' | 'critical'>(
    'healthy'
  );
  const [slotDeviceId, setSlotDeviceId] = useState('');
  const [slotMoisture, setSlotMoisture] = useState('48');

  // New Site Modal state
  const [siteName, setSiteName] = useState('');
  const [siteRegion, setSiteRegion] = useState('');
  const [siteEcosystem, setSiteEcosystem] = useState('Mixed Native Forest');
  const [siteTarget, setSiteTarget] = useState('1000');

  const loadTabs = async (selectId?: number) => {
    const list = await api.getMapTabs();
    setTabs(list);
    if (selectId) {
      setActiveTabId(selectId);
    } else if (!activeTabId || !list.find((t) => t.id === activeTabId)) {
      setActiveTabId(list[0]?.id ?? null);
    }
  };

  useEffect(() => {
    loadTabs();
  }, []);

  useEffect(() => {
    if (cropProfiles.length > 0 && !cropProfiles.find((p) => p.id === fillProfileId)) {
      setFillProfileId(cropProfiles[0].id);
    }
  }, [cropProfiles, fillProfileId]);

  const activeTab = tabs.find((t) => t.id === activeTabId) || tabs[0] || null;

  useEffect(() => {
    if (activeTab) {
      setRowsDraft(String(activeTab.rows_count));
      setColsDraft(String(activeTab.cols_count));
    }
  }, [activeTab?.id, activeTab?.rows_count, activeTab?.cols_count]);

  // O(1) lookup map for large grids up to 50x50 (2,500 dots)
  const cellBySlot = useMemo(() => {
    const map = new Map<number, MapArrangementCell>();
    if (activeTab) {
      for (const c of activeTab.arrangement) {
        map.set(c.slot_index, c);
      }
    }
    return map;
  }, [activeTab]);

  const deviceById = useMemo(() => {
    const map = new Map<string, IoTDevice>();
    for (const d of devices) {
      map.set(d.device_id, d);
    }
    return map;
  }, [devices]);

  const saveTabPatch = async (tabId: number, patch: Record<string, unknown>, msg?: string) => {
    const updated = await api.updateMapTab(tabId, patch);
    setTabs((prev) => prev.map((t) => (t.id === tabId ? updated : t)));
    if (msg) setStatusMsg(msg);
  };

  const handleCreateTab = async (e: React.FormEvent) => {
    e.preventDefault();
    const rows = Math.max(1, Math.min(50, Number(newTabRows) || 10));
    const cols = Math.max(1, Math.min(50, Number(newTabCols) || 10));
    const siteTrees = trees.filter((t) => t.site_id === newTabSiteId);
    const initialCells: MapArrangementCell[] = siteTrees
      .slice(0, rows * cols)
      .map((t, idx) => ({
        slot_index: idx,
        row: Math.floor(idx / cols),
        col: idx % cols,
        tree_id: t.id,
        tag_id: t.tag_id,
        label: t.common_name,
        health_status: t.health_status,
        iot_device_id: t.iot_device_id || null,
        moisture_hint: t.health_status === 'critical' ? 19 : t.health_status === 'needs_attention' ? 27 : 48
      }));

    const created = await api.createMapTab({
      title: newTabTitle || `Plant Layout ${tabs.length + 1}`,
      site_id: newTabSiteId,
      layout_mode: newTabMode,
      rows_count: rows,
      cols_count: cols,
      arrangement: initialCells
    });
    setNewTabTitle('');
    setShowNewTabModal(false);
    await loadTabs(created.id);
    setStatusMsg(`Saved new map tab "${created.title}" (${rows}×${cols}).`);
  };

  const handleDuplicateTab = async (tab: MapTab) => {
    const created = await api.createMapTab({
      title: `${tab.title} (Copy)`,
      site_id: tab.site_id,
      layout_mode: tab.layout_mode,
      rows_count: tab.rows_count,
      cols_count: tab.cols_count,
      row_spacing_m: tab.row_spacing_m,
      col_spacing_m: tab.col_spacing_m,
      arrangement: tab.arrangement
    });
    await loadTabs(created.id);
    setStatusMsg(`Duplicated tab "${tab.title}".`);
  };

  const handleDeleteTab = async (id: number) => {
    if (tabs.length <= 1) return;
    await api.deleteMapTab(id);
    await loadTabs();
    setStatusMsg('Removed stored map tab.');
  };

  const openSlotEditor = (slotIdx: number) => {
    if (!activeTab) return;
    const existing = cellBySlot.get(slotIdx);
    setSelectedSlotIndex(slotIdx);
    if (existing) {
      setSlotLabel(existing.label);
      setSlotTag(existing.tag_id || '');
      setSlotHealth(
        existing.health_status === 'empty' ? 'healthy' : existing.health_status || 'healthy'
      );
      setSlotDeviceId(existing.iot_device_id || '');
      setSlotMoisture(String(existing.moisture_hint ?? 48));
    } else {
      const prof = cropProfiles.find((p) => p.id === fillProfileId) || cropProfiles[0];
      setSlotLabel(prof ? prof.name : 'Sapling');
      setSlotTag(`P-${String(slotIdx + 1).padStart(3, '0')}`);
      setSlotHealth('healthy');
      setSlotDeviceId(devices[0]?.device_id || '');
      setSlotMoisture(String(prof ? Math.round((prof.optimal_moisture_min + prof.optimal_moisture_max) / 2) : 48));
    }
  };

  const handleSaveSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTab || selectedSlotIndex === null) return;
    const row = Math.floor(selectedSlotIndex / activeTab.cols_count);
    const col = selectedSlotIndex % activeTab.cols_count;
    const existing = cellBySlot.get(selectedSlotIndex);
    const filtered = activeTab.arrangement.filter((c) => c.slot_index !== selectedSlotIndex);
    filtered.push({
      slot_index: selectedSlotIndex,
      row,
      col,
      tree_id: existing?.tree_id ?? null,
      tag_id: slotTag,
      label: slotLabel,
      health_status: slotHealth,
      iot_device_id: slotDeviceId || null,
      moisture_hint: Number(slotMoisture) || 45
    });
    setSelectedSlotIndex(null);
    await saveTabPatch(activeTab.id, { arrangement: filtered }, `Saved plant dot #${selectedSlotIndex + 1}.`);
  };

  const handleClearSlot = async () => {
    if (!activeTab || selectedSlotIndex === null) return;
    const filtered = activeTab.arrangement.filter((c) => c.slot_index !== selectedSlotIndex);
    setSelectedSlotIndex(null);
    await saveTabPatch(activeTab.id, { arrangement: filtered }, `Cleared dot #${selectedSlotIndex + 1}.`);
  };

  const handleAutoArrangeFromSite = async () => {
    if (!activeTab) return;
    const siteTrees = trees.filter((t) =>
      activeTab.site_id ? t.site_id === activeTab.site_id : true
    );
    const totalSlots = activeTab.rows_count * activeTab.cols_count;
    const arranged: MapArrangementCell[] = siteTrees.slice(0, totalSlots).map((t, idx) => ({
      slot_index: idx,
      row: Math.floor(idx / activeTab.cols_count),
      col: idx % activeTab.cols_count,
      tree_id: t.id,
      tag_id: t.tag_id,
      label: t.common_name,
      health_status: t.health_status,
      iot_device_id: t.iot_device_id || null,
      moisture_hint: t.health_status === 'critical' ? 19 : t.health_status === 'needs_attention' ? 27 : 49
    }));
    await saveTabPatch(
      activeTab.id,
      { arrangement: arranged },
      `Auto-arranged ${arranged.length} site trees into ${activeTab.rows_count}×${activeTab.cols_count} numbered dots.`
    );
  };

  const handleQuickFillGrid = async () => {
    if (!activeTab) return;
    const totalSlots = activeTab.rows_count * activeTab.cols_count;
    const count = Math.max(1, Math.min(totalSlots, fillCount));
    const prof = cropProfiles.find((p) => p.id === fillProfileId) || cropProfiles[0];
    const arranged: MapArrangementCell[] = [];
    for (let idx = 0; idx < count; idx++) {
      const dev = devices.length > 0 ? devices[idx % devices.length] : null;
      const moist = prof
        ? Math.round(prof.optimal_moisture_min + ((idx * 7) % Math.max(5, prof.optimal_moisture_max - prof.optimal_moisture_min)))
        : 46;
      arranged.push({
        slot_index: idx,
        row: Math.floor(idx / activeTab.cols_count),
        col: idx % activeTab.cols_count,
        tag_id: `P-${String(idx + 1).padStart(4, '0')}`,
        label: prof ? prof.name : 'Plant',
        health_status: idx % 17 === 0 ? 'needs_attention' : 'healthy',
        iot_device_id: dev ? dev.device_id : null,
        moisture_hint: moist
      });
    }
    await saveTabPatch(
      activeTab.id,
      { arrangement: arranged },
      `Arranged ${arranged.length} numbered plant dots (${prof?.name || 'Plant'}).`
    );
  };

  const handleCreateSite = async (e: React.FormEvent) => {
    e.preventDefault();
    const created = await api.createSite({
      name: siteName,
      region: siteRegion,
      ecosystem_type: siteEcosystem,
      target_trees: Number(siteTarget)
    });
    setSiteName('');
    setSiteRegion('');
    setShowNewSiteModal(false);
    onRefreshGlobal();
    setStatusMsg(`Created plantation site "${created.name}".`);
  };

  const totalSlots = activeTab ? activeTab.rows_count * activeTab.cols_count : 0;
  const hoveredCell = hoveredSlotIndex !== null ? cellBySlot.get(hoveredSlotIndex) : undefined;
  const hoveredDevice =
    hoveredCell?.iot_device_id ? deviceById.get(hoveredCell.iot_device_id) : undefined;

  // Responsive dot sizing based on column density up to 50x50
  const dotSizeClass =
    !activeTab || activeTab.cols_count <= 10
      ? 'w-9 h-9 text-[11px]'
      : activeTab.cols_count <= 20
      ? 'w-7 h-7 text-[10px]'
      : activeTab.cols_count <= 35
      ? 'w-6 h-6 text-[9px]'
      : 'w-5 h-5 text-[8px]';

  return (
    <div className="space-y-4">
      {/* Header & Top Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-white">
            Sites & Plant Arrangement Maps (Up to 50×50 Grid)
          </h2>
          <p className="text-xs text-slate-400">
            Plants appear as numbered dots — hover any dot to inspect live data, click to edit/plant, and store multiple tabs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setShowNewSiteModal(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-200"
          >
            <Plus className="w-3.5 h-3.5 text-emerald-400" /> New Site
          </button>
          <button
            onClick={() => setShowNewTabModal(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-white"
          >
            <Plus className="w-4 h-4" /> New Map Tab
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-xs text-emerald-200">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            {statusMsg}
          </span>
          <button onClick={() => setStatusMsg('')} className="text-emerald-400 hover:text-white">
            Dismiss
          </button>
        </div>
      )}

      {/* Persistent Multi-Tab Bar */}
      <div className="flex items-center gap-1.5 overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900/80 p-1.5">
        {tabs.map((tab) => {
          const isActive = activeTab?.id === tab.id;
          return (
            <div
              key={tab.id}
              onClick={() => {
                setActiveTabId(tab.id);
                setHoveredSlotIndex(null);
              }}
              className={`group flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium cursor-pointer whitespace-nowrap transition ${
                isActive
                  ? 'bg-emerald-600 text-white shadow'
                  : 'text-slate-400 hover:bg-slate-800 hover:text-slate-100'
              }`}
            >
              {tab.layout_mode === 'grid' ? (
                <Grid3X3 className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <MapPin className="w-3.5 h-3.5 shrink-0" />
              )}

              {renamingId === tab.id ? (
                <input
                  autoFocus
                  value={renameText}
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => setRenameText(e.target.value)}
                  onBlur={async () => {
                    if (renameText.trim()) {
                      await saveTabPatch(tab.id, { title: renameText.trim() });
                    }
                    setRenamingId(null);
                  }}
                  onKeyDown={async (e) => {
                    if (e.key === 'Enter') {
                      if (renameText.trim()) {
                        await saveTabPatch(tab.id, { title: renameText.trim() });
                      }
                      setRenamingId(null);
                    }
                  }}
                  className="w-28 rounded bg-slate-950 px-1.5 py-0.5 text-xs text-white focus:outline-none"
                />
              ) : (
                <span>{tab.title}</span>
              )}

              <span
                className={`text-[10px] rounded px-1.5 py-0.5 ${
                  isActive ? 'bg-emerald-700/80 text-emerald-100' : 'bg-slate-950 text-slate-500'
                }`}
              >
                {tab.arrangement.length}
              </span>

              {tabs.length > 1 && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDeleteTab(tab.id);
                  }}
                  className={`rounded p-0.5 opacity-60 hover:opacity-100 ${
                    isActive ? 'hover:bg-emerald-700' : 'hover:bg-slate-700'
                  }`}
                  title="Delete stored tab"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          );
        })}

        <button
          onClick={() => setShowNewTabModal(true)}
          className="inline-flex items-center gap-1 rounded-xl border border-dashed border-slate-700 px-3 py-2 text-xs text-slate-400 hover:border-emerald-500/50 hover:text-emerald-300 whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" /> Add Tab
        </button>
      </div>

      {/* Active Tab Workspace */}
      {activeTab && (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 sm:p-5 space-y-4">
          {/* Tab Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-bold text-white">{activeTab.title}</span>
              <button
                onClick={() => {
                  setRenamingId(activeTab.id);
                  setRenameText(activeTab.title);
                }}
                className="p-1 text-slate-400 hover:text-white"
                title="Rename tab"
              >
                <Edit3 className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => handleDuplicateTab(activeTab)}
                className="p-1 text-slate-400 hover:text-white"
                title="Duplicate tab"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
              <span className="text-xs text-slate-400">
                • {activeTab.site_name || 'Custom Block'} • {activeTab.rows_count}×
                {activeTab.cols_count} ({totalSlots} max dots)
              </span>
            </div>

            <div className="inline-flex rounded-xl border border-slate-700 bg-slate-950 p-0.5 text-xs">
              <button
                onClick={() => saveTabPatch(activeTab.id, { layout_mode: 'grid' })}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-medium ${
                  activeTab.layout_mode === 'grid'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Grid3X3 className="w-3.5 h-3.5" /> Numbered Dots Grid
              </button>
              <button
                onClick={() => saveTabPatch(activeTab.id, { layout_mode: 'geo' })}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-medium ${
                  activeTab.layout_mode === 'geo'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <MapPin className="w-3.5 h-3.5" /> Spatial Geo Map
              </button>
            </div>
          </div>

          {activeTab.layout_mode === 'grid' ? (
            <div className="space-y-3.5">
              {/* Grid Dimensions & Quick Fill Controls */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-xs">
                <div className="flex flex-wrap items-center gap-3">
                  <label className="flex items-center gap-1.5 text-slate-300">
                    Rows (1–50):
                    <input
                      type="number"
                      min={1}
                      max={50}
                      value={rowsDraft}
                      onChange={(e) => {
                        setRowsDraft(e.target.value);
                        const num = Number(e.target.value);
                        if (Number.isFinite(num) && num >= 1 && num <= 50) {
                          saveTabPatch(activeTab.id, { rows_count: num });
                        }
                      }}
                      onBlur={() => {
                        const clamped = Math.max(1, Math.min(50, Number(rowsDraft) || 1));
                        setRowsDraft(String(clamped));
                        if (clamped !== activeTab.rows_count) {
                          saveTabPatch(activeTab.id, { rows_count: clamped });
                        }
                      }}
                      className="w-16 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-center text-white"
                    />
                  </label>
                  <label className="flex items-center gap-1.5 text-slate-300">
                    Cols (1–50):
                    <input
                      type="number"
                      min={1}
                      max={50}
                      value={colsDraft}
                      onChange={(e) => {
                        setColsDraft(e.target.value);
                        const num = Number(e.target.value);
                        if (Number.isFinite(num) && num >= 1 && num <= 50) {
                          saveTabPatch(activeTab.id, { cols_count: num });
                        }
                      }}
                      onBlur={() => {
                        const clamped = Math.max(1, Math.min(50, Number(colsDraft) || 1));
                        setColsDraft(String(clamped));
                        if (clamped !== activeTab.cols_count) {
                          saveTabPatch(activeTab.id, { cols_count: clamped });
                        }
                      }}
                      className="w-16 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-center text-white"
                    />
                  </label>
                  <span className="text-slate-400">
                    Planted: <strong className="text-emerald-400">{activeTab.arrangement.length}</strong>/
                    {totalSlots}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={fillProfileId}
                    onChange={(e) => setFillProfileId(Number(e.target.value))}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-slate-200 max-w-44"
                  >
                    {cropProfiles.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={1}
                    max={totalSlots}
                    value={fillCount}
                    onChange={(e) => setFillCount(Number(e.target.value))}
                    className="w-16 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-center text-xs text-white"
                    title="Number of plants to arrange"
                  />
                  <button
                    onClick={handleQuickFillGrid}
                    className="rounded-lg bg-emerald-600/25 border border-emerald-500/40 hover:bg-emerald-600/40 px-2.5 py-1.5 text-xs font-medium text-emerald-200"
                  >
                    Fill Dots
                  </button>
                  <button
                    onClick={handleAutoArrangeFromSite}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 px-2.5 py-1.5 text-xs text-slate-200"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-emerald-400" /> Site Trees
                  </button>
                  <button
                    onClick={() =>
                      saveTabPatch(
                        activeTab.id,
                        { arrangement: activeTab.arrangement },
                        `Tab "${activeTab.title}" saved.`
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-sky-600 hover:bg-sky-500 px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    <Save className="w-3.5 h-3.5" /> Save Tab
                  </button>
                </div>
              </div>

              {/* Hover Data Inspector HUD (updates live as cursor hovers over any numbered dot) */}
              <div className="rounded-xl border border-slate-800 bg-slate-950/90 px-4 py-3 min-h-[68px] flex flex-wrap items-center justify-between gap-3">
                {hoveredSlotIndex === null ? (
                  <div className="text-xs text-slate-400">
                    Hover your cursor over any numbered dot below to inspect its plant species, tag, health status, and live IoT moisture/temperature data. Click any dot to edit or plant.
                  </div>
                ) : hoveredCell ? (
                  <>
                    <div className="flex items-center gap-3">
                      <div
                        className={`h-9 w-9 rounded-full flex items-center justify-center text-xs font-bold text-slate-950 shrink-0 ${
                          hoveredCell.health_status === 'critical'
                            ? 'bg-rose-400'
                            : hoveredCell.health_status === 'needs_attention'
                            ? 'bg-amber-400'
                            : 'bg-emerald-400'
                        }`}
                      >
                        #{hoveredSlotIndex + 1}
                      </div>
                      <div>
                        <div className="text-xs font-bold text-white flex flex-wrap items-center gap-2">
                          <span>{hoveredCell.label}</span>
                          <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-emerald-300">
                            {hoveredCell.tag_id || `DOT-${hoveredSlotIndex + 1}`}
                          </span>
                          <span className="text-[11px] font-normal text-slate-400">
                            Row {Math.floor(hoveredSlotIndex / activeTab.cols_count) + 1}, Col{' '}
                            {(hoveredSlotIndex % activeTab.cols_count) + 1}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 capitalize">
                          Health: <strong className="text-slate-200">{hoveredCell.health_status?.replace('_', ' ') || 'healthy'}</strong>
                          {hoveredCell.iot_device_id ? ` • IoT Node: ${hoveredCell.iot_device_id}` : ' • Manual Plot'}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 text-xs">
                      <span className="inline-flex items-center gap-1.5 text-cyan-300 font-semibold">
                        <Droplets className="w-4 h-4" />
                        Moisture:{' '}
                        {hoveredDevice?.latest_soil_moisture ?? hoveredCell.moisture_hint ?? 48}%
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-amber-300 font-semibold">
                        <Thermometer className="w-4 h-4" />
                        Temp: {hoveredDevice?.latest_air_temp ?? 27}°C
                      </span>
                      {hoveredCell.tree_id && (
                        <span className="text-[11px] text-emerald-400">
                          Click to edit / view passport
                        </span>
                      )}
                    </div>
                  </>
                ) : (
                  <div className="flex items-center justify-between w-full text-xs">
                    <div className="flex items-center gap-2.5">
                      <span className="h-7 w-7 rounded-full border border-dashed border-slate-600 flex items-center justify-center text-[10px] text-slate-400">
                        #{hoveredSlotIndex + 1}
                      </span>
                      <span className="text-slate-300">
                        Empty Plot — Row {Math.floor(hoveredSlotIndex / activeTab.cols_count) + 1}, Col{' '}
                        {(hoveredSlotIndex % activeTab.cols_count) + 1}
                      </span>
                    </div>
                    <span className="text-emerald-400">Click dot to plant here</span>
                  </div>
                )}
              </div>

              {/* Numbered Dots Grid (supports up to 50x50 = 2,500 dots) */}
              <div className="overflow-auto max-h-[540px] rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                <div
                  className="grid gap-1.5 w-max mx-auto"
                  style={{
                    gridTemplateColumns: `repeat(${activeTab.cols_count}, auto)`
                  }}
                >
                  {Array.from({ length: totalSlots }).map((_, idx) => {
                    const cell = cellBySlot.get(idx);
                    const isHovered = hoveredSlotIndex === idx;

                    if (!cell) {
                      return (
                        <button
                          key={idx}
                          type="button"
                          onMouseEnter={() => setHoveredSlotIndex(idx)}
                          onFocus={() => setHoveredSlotIndex(idx)}
                          onClick={() => openSlotEditor(idx)}
                          className={`${dotSizeClass} rounded-full border border-slate-700/70 bg-slate-900/60 text-slate-500 hover:border-emerald-400 hover:text-emerald-300 flex items-center justify-center font-mono transition ${
                            isHovered ? 'ring-2 ring-emerald-400/60 scale-110' : ''
                          }`}
                        >
                          {idx + 1}
                        </button>
                      );
                    }

                    const dotBg =
                      cell.health_status === 'critical'
                        ? 'bg-rose-500 text-white shadow-rose-500/30'
                        : cell.health_status === 'needs_attention'
                        ? 'bg-amber-400 text-slate-950 shadow-amber-400/30'
                        : 'bg-emerald-500 text-slate-950 shadow-emerald-500/30';

                    return (
                      <button
                        key={idx}
                        type="button"
                        onMouseEnter={() => setHoveredSlotIndex(idx)}
                        onFocus={() => setHoveredSlotIndex(idx)}
                        onClick={() => openSlotEditor(idx)}
                        className={`${dotSizeClass} rounded-full font-bold font-mono flex items-center justify-center shadow-sm transition ${dotBg} ${
                          cell.iot_device_id ? 'ring-1 ring-sky-300/70' : ''
                        } ${isHovered ? 'ring-2 ring-white scale-115 z-10' : 'hover:scale-110'}`}
                      >
                        {idx + 1}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Legend */}
              <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-400 pt-1">
                <span className="flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded-full bg-emerald-500" /> Healthy Plant
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded-full bg-amber-400" /> Needs Attention
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded-full bg-rose-500" /> Critical
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded-full border border-slate-600 bg-slate-900" /> Empty Slot
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded-full bg-emerald-500 ring-1 ring-sky-300" /> Linked IoT Sensor
                </span>
              </div>
            </div>
          ) : (
            <PlantationMap
              sites={sites}
              trees={trees}
              devices={devices}
              selectedSiteId={activeTab.site_id || sites[0]?.id || 'all'}
              onSelectSite={(sid) => saveTabPatch(activeTab.id, { site_id: sid })}
              onSelectTree={onSelectTree}
            />
          )}
        </div>
      )}

      {/* Slot Editor Modal */}
      {selectedSlotIndex !== null && activeTab && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleSaveSlot}
            className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-950 p-6 space-y-3.5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">
                Dot #{selectedSlotIndex + 1} (Row{' '}
                {Math.floor(selectedSlotIndex / activeTab.cols_count) + 1}, Col{' '}
                {(selectedSlotIndex % activeTab.cols_count) + 1})
              </h3>
              <button
                type="button"
                onClick={() => setSelectedSlotIndex(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="text-xs text-slate-400">Pick Plant / House Plant / Crop</label>
              <select
                value=""
                onChange={(e) => {
                  if (e.target.value) setSlotLabel(e.target.value);
                }}
                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-200"
              >
                <option value="">Quick-pick from library...</option>
                {cropProfiles.map((p) => (
                  <option key={p.id} value={p.name}>
                    {p.name} ({p.category})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs text-slate-400">Plant / Species Name</label>
              <input
                required
                value={slotLabel}
                onChange={(e) => setSlotLabel(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
              />
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="text-xs text-slate-400">Tag Code</label>
                <input
                  value={slotTag}
                  onChange={(e) => setSlotTag(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400">Moisture %</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={slotMoisture}
                  onChange={(e) => setSlotMoisture(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400">Status</label>
                <select
                  value={slotHealth}
                  onChange={(e) =>
                    setSlotHealth(e.target.value as 'healthy' | 'needs_attention' | 'critical')
                  }
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-2 py-2 text-xs text-white"
                >
                  <option value="healthy">Healthy</option>
                  <option value="needs_attention">Attention</option>
                  <option value="critical">Critical</option>
                </select>
              </div>
            </div>

            <div>
              <label className="text-xs text-slate-400">Linked IoT Sensor (Optional)</label>
              <select
                value={slotDeviceId}
                onChange={(e) => setSlotDeviceId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
              >
                <option value="">None</option>
                {devices.map((d) => (
                  <option key={d.device_id} value={d.device_id}>
                    {d.device_id} — {d.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleClearSlot}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 px-3 py-2 text-xs text-rose-300 hover:bg-rose-950/40"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Clear
                </button>
                {cellBySlot.get(selectedSlotIndex)?.tree_id && (
                  <button
                    type="button"
                    onClick={() => {
                      const tid = cellBySlot.get(selectedSlotIndex)?.tree_id;
                      const t = trees.find((x) => x.id === tid);
                      setSelectedSlotIndex(null);
                      if (t) onSelectTree(t);
                    }}
                    className="rounded-lg border border-emerald-500/30 px-3 py-2 text-xs text-emerald-300 hover:bg-emerald-950/30"
                  >
                    Tree Passport
                  </button>
                )}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedSlotIndex(null)}
                  className="rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-300"
                >
                  Cancel
                </button>
                <button className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-semibold text-white">
                  Save Plot
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Create New Tab Modal */}
      {showNewTabModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleCreateTab}
            className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-950 p-6 space-y-3.5 shadow-2xl"
          >
            <h3 className="text-base font-bold text-white">Create & Store New Map Tab</h3>
            <div>
              <label className="text-xs text-slate-400">Tab Name</label>
              <input
                required
                value={newTabTitle}
                onChange={(e) => setNewTabTitle(e.target.value)}
                placeholder="e.g., 50x50 Nursery Block, Indoor House Plants"
                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-slate-400">Site</label>
                <select
                  value={newTabSiteId}
                  onChange={(e) => setNewTabSiteId(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
                >
                  {sites.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs text-slate-400">Map Type</label>
                <select
                  value={newTabMode}
                  onChange={(e) => setNewTabMode(e.target.value as 'grid' | 'geo')}
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
                >
                  <option value="grid">Numbered Dots Grid</option>
                  <option value="geo">Spatial Geo Map</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-slate-400">Rows (max 50)</label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={newTabRows}
                  onChange={(e) => setNewTabRows(Math.max(1, Math.min(50, Number(e.target.value) || 1)))}
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400">Columns (max 50)</label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={newTabCols}
                  onChange={(e) => setNewTabCols(Math.max(1, Math.min(50, Number(e.target.value) || 1)))}
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowNewTabModal(false)}
                className="rounded-lg border border-slate-700 px-4 py-2 text-xs text-slate-300"
              >
                Cancel
              </button>
              <button className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-semibold text-white">
                Store Tab
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Create New Site Modal */}
      {showNewSiteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleCreateSite}
            className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-950 p-6 space-y-3.5"
          >
            <h3 className="text-base font-bold text-white">Create New Plantation Site</h3>
            <input
              required
              placeholder="Site Name"
              value={siteName}
              onChange={(e) => setSiteName(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
            />
            <input
              required
              placeholder="Region / District"
              value={siteRegion}
              onChange={(e) => setSiteRegion(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
            />
            <input
              placeholder="Ecosystem Type"
              value={siteEcosystem}
              onChange={(e) => setSiteEcosystem(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
            />
            <input
              type="number"
              placeholder="Target Tree Count"
              value={siteTarget}
              onChange={(e) => setSiteTarget(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowNewSiteModal(false)}
                className="rounded-lg border border-slate-700 px-4 py-2 text-xs text-slate-300"
              >
                Cancel
              </button>
              <button className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white">
                Create Site
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
