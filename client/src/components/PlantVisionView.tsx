import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Upload,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  Leaf,
  History,
  Search,
  Settings,
  Globe2,
  ExternalLink
} from 'lucide-react';
import { api } from '../api';
import type {
  AppMode,
  BotanicalIdentifyResult,
  BotanicalLookupResult,
  CropProfile,
  FarmPlant,
  PlantVisionScan,
  Tree
} from '../types';

interface PlantVisionViewProps {
  profiles: CropProfile[];
  trees: Tree[];
  farmPlants: FarmPlant[];
  appMode?: AppMode;
}

export const PlantVisionView: React.FC<PlantVisionViewProps> = ({
  profiles,
  trees,
  farmPlants,
  appMode = 'demo'
}) => {
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'house' | 'crops' | 'trees' | 'farm'>('all');
  const [selectedKey, setSelectedKey] = useState<string>('');
  const [plantName, setPlantName] = useState('Monstera Deliciosa');
  const [cropProfileId, setCropProfileId] = useState<string>('');
  const [organ, setOrgan] = useState<'leaf' | 'flower' | 'fruit' | 'bark'>('leaf');
  const [symptoms, setSymptoms] = useState('');
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [result, setResult] = useState<PlantVisionScan | null>(null);
  const [history, setHistory] = useState<PlantVisionScan[]>([]);
  const [analyzing, setAnalyzing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Botanical API state
  const [botanicalConfig, setBotanicalConfig] = useState<{
    provider: 'gbif_keyless' | 'plantnet' | 'plant_id';
    has_plantnet_key: boolean;
    has_plant_id_key: boolean;
  } | null>(null);
  const [showApiSettings, setShowApiSettings] = useState(false);
  const [apiProvider, setApiProvider] = useState<'gbif_keyless' | 'plantnet' | 'plant_id'>('gbif_keyless');
  const [plantnetKey, setPlantnetKey] = useState('');
  const [plantIdKey, setPlantIdKey] = useState('');
  const [identifyResult, setIdentifyResult] = useState<BotanicalIdentifyResult | null>(null);
  const [lookupQuery, setLookupQuery] = useState('');
  const [lookupResult, setLookupResult] = useState<BotanicalLookupResult | null>(null);
  const [lookingUp, setLookingUp] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    api.getVisionScans().then(setHistory).catch(() => { });
    api
      .getBotanicalConfig()
      .then((cfg) => {
        setBotanicalConfig(cfg);
        setApiProvider(cfg.provider);
      })
      .catch(() => { });
  }, []);

  const housePlants = useMemo(
    () => profiles.filter((p) => p.category === 'House Plant'),
    [profiles]
  );
  const otherProfiles = useMemo(
    () => profiles.filter((p) => p.category !== 'House Plant'),
    [profiles]
  );

  const allSelectablePlants = useMemo(() => {
    const list: Array<{
      key: string;
      label: string;
      group: 'house' | 'crops' | 'trees' | 'farm';
      name: string;
      profileId: string;
    }> = [];

    for (const hp of housePlants) {
      list.push({
        key: `profile:${hp.id}`,
        label: `${hp.name} (House Plant)`,
        group: 'house',
        name: hp.name,
        profileId: String(hp.id)
      });
    }
    for (const cp of otherProfiles) {
      list.push({
        key: `profile:${cp.id}`,
        label: `${cp.name} (${cp.category})`,
        group: 'crops',
        name: cp.name,
        profileId: String(cp.id)
      });
    }
    for (const t of trees) {
      const matched = profiles.find((p) =>
        p.name.toLowerCase().includes(t.common_name.toLowerCase().split(' ')[0])
      );
      list.push({
        key: `tree:${t.id}`,
        label: `${t.tag_id} — ${t.common_name} (${t.site_name || 'Tree'})`,
        group: 'trees',
        name: `${t.common_name} (${t.tag_id})`,
        profileId: matched ? String(matched.id) : ''
      });
    }
    for (const fp of farmPlants) {
      list.push({
        key: `farm:${fp.id}`,
        label: `${fp.plant_code} — ${fp.name} (${fp.row_zone})`,
        group: 'farm',
        name: `${fp.name} (${fp.plant_code})`,
        profileId: fp.crop_profile_id ? String(fp.crop_profile_id) : ''
      });
    }
    return list;
  }, [housePlants, otherProfiles, trees, farmPlants, profiles]);

  const visiblePlants = useMemo(() => {
    if (categoryFilter === 'all') return allSelectablePlants;
    return allSelectablePlants.filter((item) => item.group === categoryFilter);
  }, [allSelectablePlants, categoryFilter]);

  useEffect(() => {
    if (!selectedKey && housePlants.length > 0) {
      const first = housePlants[0];
      setSelectedKey(`profile:${first.id}`);
      setPlantName(first.name);
      setCropProfileId(String(first.id));
    }
  }, [housePlants, selectedKey]);

  const handleSelectPlant = (key: string) => {
    setSelectedKey(key);
    const found = allSelectablePlants.find((p) => p.key === key);
    if (found) {
      setPlantName(found.name);
      setCropProfileId(found.profileId);
    }
  };

  const handleSaveApiConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    const saved = await api.saveBotanicalConfig({
      provider: apiProvider,
      plantnet_api_key: plantnetKey,
      plant_id_api_key: plantIdKey
    });
    setBotanicalConfig(saved);
    setShowApiSettings(false);
  };

  const handleBotanicalLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lookupQuery.trim()) return;
    setLookingUp(true);
    setErrorMsg('');
    try {
      const data = await api.lookupBotanical(lookupQuery.trim());
      setLookupResult(data);
      if (data.matched) {
        setPlantName(data.wikipedia_title || data.canonical_name);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Botanical lookup failed.');
    } finally {
      setLookingUp(false);
    }
  };

  const runBotanicalIdentify = async (imageDataUrl: string, hint: string) => {
    try {
      const idRes = await api.identifyBotanicalImage({
        image_data_url: imageDataUrl,
        organ,
        hint_name: hint
      });
      setIdentifyResult(idRes);
      if (idRes.top_match && !idRes.requires_vision_key) {
        const displayName =
          idRes.top_match.common_names[0] || idRes.top_match.scientific_name;
        setPlantName(displayName);
      }
      if (idRes.matched_profile) {
        setCropProfileId(String(idRes.matched_profile.id));
      }
      return idRes;
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Botanical API identification failed.');
      return null;
    }
  };

  const analyzeImageElement = async (
    img: HTMLImageElement,
    previewDataUrl: string,
    fileHint: string
  ) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const size = 160;
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(img, 0, 0, size, size);

    const imgData = ctx.getImageData(0, 0, size, size).data;
    let greenPx = 0;
    let yellowPx = 0;
    let brownPx = 0;
    let darkPx = 0;
    let sumBright = 0;
    const total = size * size;

    for (let i = 0; i < imgData.length; i += 4) {
      const r = imgData[i];
      const g = imgData[i + 1];
      const b = imgData[i + 2];
      const bright = (r + g + b) / (3 * 255);
      sumBright += bright;

      if (bright < 0.16) {
        darkPx++;
      } else if (g > r * 1.08 && g > b * 1.12 && g > 55) {
        greenPx++;
      } else if (r > 135 && g > 125 && b < 110 && Math.abs(r - g) < 55) {
        yellowPx++;
      } else if (r > g * 1.15 && r > b * 1.25 && r > 70 && g < 150) {
        brownPx++;
      }
    }

    const isGenericFile = /^(img|dsc|pxl|screenshot|whatsapp|photo|image|cam|\d)/i.test(
      fileHint.trim()
    );
    const effectiveHint = fileHint && !isGenericFile ? fileHint : plantName;

    setAnalyzing(true);
    setErrorMsg('');
    try {
      const idRes = await runBotanicalIdentify(previewDataUrl, effectiveHint);
      const effectiveProfileId = idRes?.matched_profile
        ? idRes.matched_profile.id
        : cropProfileId
          ? Number(cropProfileId)
          : null;
      const effectiveName =
        idRes?.top_match && !idRes.requires_vision_key
          ? `${idRes.top_match.common_names[0] || idRes.top_match.scientific_name} (${idRes.top_match.scientific_name})`
          : plantName || 'Plant Specimen';

      const scan = await api.analyzePlantPicture({
        plant_name: effectiveName,
        crop_profile_id: effectiveProfileId,
        green_ratio: greenPx / total,
        yellow_ratio: yellowPx / total,
        brown_ratio: brownPx / total,
        dark_ratio: darkPx / total,
        brightness: sumBright / total,
        symptoms,
        image_preview: previewDataUrl.slice(0, 180000)
      });
      setResult(scan);
      api.getVisionScans().then(setHistory);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to analyze image.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const baseFilename = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ');
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      setPreviewUrl(dataUrl);
      const img = new Image();
      img.onload = () => analyzeImageElement(img, dataUrl, baseFilename);
      img.onerror = () => setErrorMsg('Could not decode selected image file.');
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const runDemoSpecimen = async (preset: 'healthy' | 'chlorosis' | 'drought') => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = 160;
    canvas.height = 160;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 160, 160);
    ctx.beginPath();
    ctx.ellipse(80, 80, 48, 66, Math.PI / 8, 0, Math.PI * 2);
    ctx.fillStyle =
      preset === 'healthy' ? '#22c55e' : preset === 'chlorosis' ? '#eab308' : '#92400e';
    ctx.fill();

    if (preset === 'drought') {
      ctx.fillStyle = '#78350f';
      ctx.fillRect(55, 50, 35, 35);
    }

    const dataUrl = canvas.toDataURL('image/png');
    setPreviewUrl(dataUrl);
    const ratios =
      preset === 'healthy'
        ? { green_ratio: 0.62, yellow_ratio: 0.04, brown_ratio: 0.03 }
        : preset === 'chlorosis'
          ? { green_ratio: 0.24, yellow_ratio: 0.31, brown_ratio: 0.06 }
          : { green_ratio: 0.19, yellow_ratio: 0.15, brown_ratio: 0.26 };

    setAnalyzing(true);
    setErrorMsg('');
    try {
      await runBotanicalIdentify('', plantName);
      const scan = await api.analyzePlantPicture({
        plant_name: `${plantName} (${preset} test)`,
        crop_profile_id: cropProfileId ? Number(cropProfileId) : null,
        ...ratios,
        dark_ratio: 0.05,
        brightness: 0.56,
        symptoms: preset === 'drought' ? 'wilting leaf margins' : symptoms,
        image_preview: dataUrl
      });
      setResult(scan);
      api.getVisionScans().then(setHistory);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Analysis failed.');
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <div className="space-y-6">
      <canvas ref={canvasRef} className="hidden" />

      {/* Header */}
      <div className="rounded-2xl border border-emerald-500/25 bg-gradient-to-r from-emerald-950/40 via-slate-900 to-slate-900 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-emerald-500/20 p-2.5 text-emerald-400">
            <Camera className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-base font-bold text-white">
              Photo Health AI & Live Botanical Species Identification
            </h2>
            <p className="text-xs text-slate-400">
              Identifies plant taxonomy via live GBIF + Wikipedia Botanical API (and PlantNet / Plant.id photo recognition) across {allSelectablePlants.length} plants & house plants.
            </p>
          </div>
        </div>

        <button
          onClick={() => setShowApiSettings(!showApiSettings)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-950 hover:bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-200 shrink-0"
        >
          <Settings className="w-4 h-4 text-sky-400" />
          Botanical API:{' '}
          <span className="text-emerald-400 uppercase">
            {botanicalConfig?.provider === 'plantnet'
              ? 'PlantNet'
              : botanicalConfig?.provider === 'plant_id'
                ? 'Plant.id'
                : 'GBIF Live'}
          </span>
        </button>
      </div>

      {/* Botanical API Configuration Panel */}
      {showApiSettings && (
        <form
          onSubmit={handleSaveApiConfig}
          className="rounded-2xl border border-sky-500/30 bg-slate-900/80 p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-white">
              Botanical Species Identification API Settings
            </h3>
            <span className="text-[11px] text-slate-400">
              GBIF + Wikipedia works free with zero key; add a free PlantNet key (my.plantnet.org) for raw photo-to-species AI
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="text-xs text-slate-400">Identification Provider</label>
              <select
                value={apiProvider}
                onChange={(e) =>
                  setApiProvider(e.target.value as 'gbif_keyless' | 'plantnet' | 'plant_id')
                }
                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              >
                <option value="gbif_keyless">GBIF + Wikipedia Botanical API (Keyless)</option>
                <option value="plantnet">PlantNet Photo Identify API + GBIF</option>
                <option value="plant_id">Kindwise Plant.id v3 API + GBIF</option>
              </select>
            </div>

            {apiProvider === 'plantnet' && (
              <div className="md:col-span-2">
                <label className="text-xs text-slate-400">
                  PlantNet API Key {botanicalConfig?.has_plantnet_key ? '(saved)' : ''}
                </label>
                <input
                  type="password"
                  value={plantnetKey}
                  onChange={(e) => setPlantnetKey(e.target.value)}
                  placeholder="Paste free API key from https://my.plantnet.org/"
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                />
              </div>
            )}

            {apiProvider === 'plant_id' && (
              <div className="md:col-span-2">
                <label className="text-xs text-slate-400">
                  Plant.id API Key {botanicalConfig?.has_plant_id_key ? '(saved)' : ''}
                </label>
                <input
                  type="password"
                  value={plantIdKey}
                  onChange={(e) => setPlantIdKey(e.target.value)}
                  placeholder="Paste Plant.id v3 API key"
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                />
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowApiSettings(false)}
              className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300"
            >
              Close
            </button>
            <button className="rounded-lg bg-sky-600 hover:bg-sky-500 px-4 py-1.5 text-xs font-semibold text-white">
              Save Botanical API
            </button>
          </div>
        </form>
      )}

      {/* Live GBIF Botanical Species Search Bar */}
      <form
        onSubmit={handleBotanicalLookup}
        className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
      >
        <div className="flex items-center gap-2 text-xs font-semibold text-sky-300 shrink-0">
          <Globe2 className="w-4 h-4" />
          Live Botanical Data Lookup (GBIF):
        </div>
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
          <input
            value={lookupQuery}
            onChange={(e) => setLookupQuery(e.target.value)}
            placeholder="Identify/lookup any plant or scientific name (e.g., Monstera deliciosa, Azadirachta indica, Peace Lily)..."
            className="w-full rounded-xl border border-slate-700 bg-slate-950 pl-9 pr-3 py-2 text-xs text-white focus:border-emerald-500 focus:outline-none"
          />
        </div>
        <button
          disabled={lookingUp}
          className="rounded-xl bg-sky-600 hover:bg-sky-500 px-4 py-2 text-xs font-semibold text-white shrink-0"
        >
          {lookingUp ? 'Searching GBIF...' : 'Lookup Species'}
        </button>
      </form>

      {lookupResult && (
        <div className="rounded-2xl border border-sky-500/30 bg-slate-900/80 p-4 flex flex-col sm:flex-row items-start gap-4">
          {lookupResult.thumbnail_url && (
            <img
              src={lookupResult.thumbnail_url}
              alt={lookupResult.canonical_name}
              className="h-20 w-20 rounded-xl object-cover border border-slate-700 shrink-0"
            />
          )}
          <div className="flex-1 min-w-0 space-y-1 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-bold text-white">
                {lookupResult.wikipedia_title || lookupResult.canonical_name}
              </span>
              <span className="italic text-emerald-300">{lookupResult.scientific_name}</span>
              <span className="rounded bg-sky-500/20 px-2 py-0.5 text-[10px] text-sky-300">
                Family: {lookupResult.family} • Genus: {lookupResult.genus}
              </span>
              {lookupResult.gbif_key && (
                <span className="text-[10px] text-slate-400">GBIF #{lookupResult.gbif_key}</span>
              )}
            </div>
            {lookupResult.wikipedia_summary && (
              <p className="text-slate-300 leading-relaxed">{lookupResult.wikipedia_summary}</p>
            )}
            {lookupResult.wikipedia_url && (
              <a
                href={lookupResult.wikipedia_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-sky-400 hover:underline pt-0.5"
              >
                Botanical Reference <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-950/30 px-4 py-2.5 text-xs text-rose-200">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Upload / Camera Capture Card */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-4">
          {/* Category Filter Chips */}
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { key: 'all' as const, label: `All Plants (${allSelectablePlants.length})` },
              { key: 'house' as const, label: `House Plants (${housePlants.length})` },
              { key: 'crops' as const, label: `Crops & Orchards (${otherProfiles.length})` },
              { key: 'trees' as const, label: `Tagged Trees (${trees.length})` },
              { key: 'farm' as const, label: `Nursery Farm (${farmPlants.length})` }
            ].map((c) => (
              <button
                key={c.key}
                type="button"
                onClick={() => setCategoryFilter(c.key)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${categoryFilter === c.key
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-950 text-slate-400 hover:text-white border border-slate-800'
                  }`}
              >
                {c.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-xs text-slate-400">Select Any Plant</label>
              <select
                value={selectedKey}
                onChange={(e) => handleSelectPlant(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              >
                <option value="">Choose plant...</option>
                {visiblePlants.map((p) => (
                  <option key={p.key} value={p.key}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs text-slate-400">Specimen / Hint Name</label>
              <input
                value={plantName}
                onChange={(e) => setPlantName(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="text-xs text-slate-400">Plant Part (Organ)</label>
              <select
                value={organ}
                onChange={(e) => setOrgan(e.target.value as 'leaf' | 'flower' | 'fruit' | 'bark')}
                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              >
                <option value="leaf">Leaf</option>
                <option value="flower">Flower</option>
                <option value="fruit">Fruit</option>
                <option value="bark">Bark</option>
              </select>
            </div>
          </div>

          <div>
            <label className="text-xs text-slate-400">Observed Symptoms (Optional)</label>
            <input
              value={symptoms}
              onChange={(e) => setSymptoms(e.target.value)}
              placeholder="e.g., drooping leaves, yellow tips, dry soil"
              className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
            />
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleFileChange}
            className="hidden"
          />

          <div
            onClick={() => fileInputRef.current?.click()}
            className="cursor-pointer rounded-2xl border-2 border-dashed border-slate-700 hover:border-emerald-500/60 bg-slate-950/70 p-6 text-center transition flex flex-col items-center justify-center gap-2 min-h-44"
          >
            {previewUrl ? (
              <img
                src={previewUrl}
                alt="Plant preview"
                className="max-h-40 rounded-xl object-contain"
              />
            ) : (
              <>
                <div className="rounded-full bg-emerald-500/15 p-3 text-emerald-400">
                  <Upload className="w-6 h-6" />
                </div>
                <div className="text-sm font-semibold text-white">
                  Tap to Capture Photo or Upload Plant Image
                </div>
                <div className="text-xs text-slate-400">
                  Identifies species via Botanical API & checks leaf health
                </div>
              </>
            )}
          </div>

          {appMode === 'demo' && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-[11px] text-slate-400">Quick sample test:</span>
            <button
              type="button"
              onClick={() => runDemoSpecimen('healthy')}
              className="rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 px-2.5 py-1 text-[11px] font-medium text-emerald-300"
            >
              Healthy Leaf
            </button>
            <button
              type="button"
              onClick={() => runDemoSpecimen('chlorosis')}
              className="rounded-lg bg-amber-500/15 hover:bg-amber-500/25 px-2.5 py-1 text-[11px] font-medium text-amber-300"
            >
              Yellowing / Chlorosis
            </button>
            <button
              type="button"
              onClick={() => runDemoSpecimen('drought')}
              className="rounded-lg bg-rose-500/15 hover:bg-rose-500/25 px-2.5 py-1 text-[11px] font-medium text-rose-300"
            >
              Dry / Scorched Leaf
            </button>
          </div>
          )}
        </div>

        {/* Botanical ID + Diagnostic Report */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-emerald-400" />
              Botanical Identification & Health Diagnosis
            </h3>
            {result && (
              <span
                className={`rounded-full px-3 py-1 text-xs font-bold ${result.health_score >= 80
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : result.health_score >= 60
                    ? 'bg-amber-500/20 text-amber-300'
                    : 'bg-rose-500/20 text-rose-300'
                  }`}
              >
                Health: {result.health_score}/100
              </span>
            )}
          </div>

          {identifyResult && (
            <div className="rounded-xl border border-sky-500/30 bg-sky-950/20 p-3.5 text-xs space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-sky-300 flex items-center gap-1.5">
                  <Globe2 className="w-3.5 h-3.5" />
                  {identifyResult.provider_used}
                </span>
                {identifyResult.top_match && (
                  <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                    Match {identifyResult.top_match.score_pct}%
                  </span>
                )}
              </div>

              {identifyResult.top_match ? (
                <div>
                  <div className="text-white font-semibold">
                    {identifyResult.top_match.common_names[0] ||
                      identifyResult.top_match.scientific_name}{' '}
                    <span className="italic text-emerald-300">
                      ({identifyResult.top_match.scientific_name})
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Family: {identifyResult.top_match.family} • Genus:{' '}
                    {identifyResult.top_match.genus}
                    {identifyResult.botanical?.gbif_key
                      ? ` • GBIF #${identifyResult.botanical.gbif_key}`
                      : ''}
                  </div>
                </div>
              ) : (
                <div className="text-slate-300">No species match returned for hint.</div>
              )}

              {identifyResult.notice && (
                <div className="text-[11px] text-amber-300 pt-1">{identifyResult.notice}</div>
              )}
            </div>
          )}

          {analyzing ? (
            <div className="py-16 text-center text-xs text-emerald-300 animate-pulse">
              Querying Botanical Data API & analyzing leaf biomarkers...
            </div>
          ) : !result ? (
            <div className="py-12 text-center text-xs text-slate-500">
              Upload a plant photo or run a quick sample test to identify taxonomy and get tailored care tips.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-3.5">
                <div className="text-xs font-bold text-white flex items-center gap-2">
                  {result.health_score >= 75 ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-amber-400" />
                  )}
                  {result.status} {result.crop_name ? `• ${result.crop_name}` : ''}
                </div>
                <p className="mt-1 text-xs text-slate-300">{result.diagnosis}</p>
              </div>

              <div className="grid grid-cols-3 gap-2.5 text-xs">
                <div className="rounded-xl bg-slate-950/70 p-2.5 border border-slate-800">
                  <div className="text-[11px] text-slate-400">Chlorophyll Green</div>
                  <div className="font-bold text-emerald-400">
                    {(result.green_ratio * 100).toFixed(1)}%
                  </div>
                </div>
                <div className="rounded-xl bg-slate-950/70 p-2.5 border border-slate-800">
                  <div className="text-[11px] text-slate-400">Chlorosis Yellow</div>
                  <div className="font-bold text-amber-300">
                    {(result.yellow_ratio * 100).toFixed(1)}%
                  </div>
                </div>
                <div className="rounded-xl bg-slate-950/70 p-2.5 border border-slate-800">
                  <div className="text-[11px] text-slate-400">Necrosis Brown</div>
                  <div className="font-bold text-rose-300">
                    {(result.brown_ratio * 100).toFixed(1)}%
                  </div>
                </div>
              </div>

              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-emerald-400 mb-2 flex items-center gap-1.5">
                  <Leaf className="w-3.5 h-3.5" /> Actionable Care Recommendations
                </h4>
                <ul className="space-y-2">
                  {result.tips.map((tip, i) => (
                    <li
                      key={i}
                      className="rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs text-slate-200 flex items-start gap-2"
                    >
                      <span className="mt-0.5 h-1.5 w-1.5 rounded-full bg-emerald-400 shrink-0" />
                      <span>{tip}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Scan History */}
      {history.length > 0 && (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
          <h3 className="text-sm font-bold text-white flex items-center gap-2 mb-3">
            <History className="w-4 h-4 text-sky-400" /> Recent Plant Photo Scans
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {history.slice(0, 6).map((h) => (
              <div
                key={h.id}
                className="rounded-xl border border-slate-800 bg-slate-950/80 p-3 flex items-center gap-3 text-xs"
              >
                {h.image_preview ? (
                  <img
                    src={h.image_preview}
                    alt={h.plant_name}
                    className="h-12 w-12 rounded-lg object-cover shrink-0 border border-slate-800"
                  />
                ) : (
                  <div className="h-12 w-12 rounded-lg bg-slate-900 flex items-center justify-center text-emerald-400 shrink-0">
                    <Leaf className="w-5 h-5" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-white truncate">{h.plant_name}</div>
                  <div className="text-[11px] text-slate-400 truncate">{h.status}</div>
                  <div className="text-[11px] text-emerald-400 font-semibold">
                    Score {h.health_score}/100
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
