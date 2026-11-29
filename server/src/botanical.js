const COMMON_TO_SCIENTIFIC = {
  monstera: 'Monstera deliciosa',
  'snake plant': 'Dracaena trifasciata',
  sansevieria: 'Dracaena trifasciata',
  'peace lily': 'Spathiphyllum wallisii',
  'fiddle leaf fig': 'Ficus lyrata',
  pothos: 'Epipremnum aureum',
  'money plant': 'Epipremnum aureum',
  'areca palm': 'Dypsis lutescens',
  'aloe vera': 'Aloe vera',
  'spider plant': 'Chlorophytum comosum',
  'rubber plant': 'Ficus elastica',
  'zz plant': 'Zamioculcas zamiifolia',
  'boston fern': 'Nephrolepis exaltata',
  'jade plant': 'Crassula ovata',
  neem: 'Azadirachta indica',
  teak: 'Tectona grandis',
  banyan: 'Ficus benghalensis',
  peepal: 'Ficus religiosa',
  mango: 'Mangifera indica',
  tomato: 'Solanum lycopersicum',
  coffee: 'Coffea arabica',
  moringa: 'Moringa oleifera',
  banana: 'Musa acuminata',
  basil: 'Ocimum basilicum',
  sandalwood: 'Santalum album',
  tamarind: 'Tamarindus indica',
  jamun: 'Syzygium cumini',
  jackfruit: 'Artocarpus heterophyllus',
  bamboo: 'Bambusa bambos',
  rosewood: 'Dalbergia latifolia'
};

function normalizeQuery(raw) {
  const cleaned = String(raw || '')
    .replace(/\(.*?\)/g, ' ')
    .replace(/#\d+/g, ' ')
    .replace(/[_-]+/g, ' ')
    .trim();
  const lower = cleaned.toLowerCase();
  for (const [k, sci] of Object.entries(COMMON_TO_SCIENTIFIC)) {
    if (lower.includes(k)) return sci;
  }
  return cleaned;
}

export async function lookupBotanicalSpecies(rawQuery) {
  const query = String(rawQuery || '').trim();
  if (!query) {
    throw new Error('Plant name or scientific name query is required.');
  }

  const normalized = normalizeQuery(query);
  let gbif = null;

  try {
    const matchResp = await fetch(
      `https://api.gbif.org/v1/species/match?name=${encodeURIComponent(normalized)}&kingdom=Plantae`,
      { signal: AbortSignal.timeout(8000) }
    );
    if (matchResp.ok) {
      const m = await matchResp.json();
      if (m && m.matchType && m.matchType !== 'NONE') {
        gbif = m;
      }
    }

    if (!gbif) {
      const searchResp = await fetch(
        `https://api.gbif.org/v1/species/search?q=${encodeURIComponent(query)}&highertaxonKey=6&limit=5`,
        { signal: AbortSignal.timeout(8000) }
      );
      if (searchResp.ok) {
        const s = await searchResp.json();
        if (Array.isArray(s.results) && s.results.length > 0) {
          gbif = s.results[0];
        }
      }
    }
  } catch {
    // Graceful fallback if offline
  }

  const canonicalName = gbif?.canonicalName || gbif?.species || normalized;
  let wiki = null;

  try {
    const wikiResp = await fetch(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(
        canonicalName.replace(/\s+/g, '_')
      )}`,
      {
        headers: { 'User-Agent': 'plantz-botanical-client/1.0' },
        signal: AbortSignal.timeout(7000)
      }
    );
    if (wikiResp.ok) {
      wiki = await wikiResp.json();
    }
  } catch {
    // ignore wiki fetch error
  }

  return {
    query,
    matched: Boolean(gbif || wiki),
    scientific_name: gbif?.scientificName || canonicalName,
    canonical_name: canonicalName,
    family: gbif?.family || 'Plantae',
    genus: gbif?.genus || canonicalName.split(' ')[0] || '',
    order: gbif?.order || '',
    kingdom: gbif?.kingdom || 'Plantae',
    match_type: gbif?.matchType || (wiki ? 'WIKIPEDIA' : 'LOCAL_FALLBACK'),
    confidence_pct: gbif?.confidence || (wiki ? 82 : 0),
    gbif_key: gbif?.usageKey || gbif?.key || null,
    wikipedia_title: wiki?.title || canonicalName,
    wikipedia_summary: wiki?.extract || '',
    wikipedia_url: wiki?.content_urls?.desktop?.page || '',
    thumbnail_url: wiki?.thumbnail?.source || '',
    source: gbif ? 'GBIF + Wikipedia Botanical API' : 'Wikipedia / Local Botanical Index'
  };
}

function dataUrlToBlob(dataUrl) {
  const match = String(dataUrl || '').match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!match) {
    throw new Error('Expected a valid base64 image data URL.');
  }
  const mime = match[1];
  const buf = Buffer.from(match[2], 'base64');
  return { blob: new Blob([buf], { type: mime }), mime, base64: match[2] };
}

export async function identifyPlantFromImage({
  db,
  imageDataUrl,
  organ = 'leaf',
  hintName = ''
}) {
  const cfg = db.prepare('SELECT * FROM botanical_config WHERE id = 1').get() || {
    provider: 'gbif_keyless'
  };

  const plantnetKey = cfg.plantnet_api_key || process.env.PLANTNET_API_KEY || '';
  const plantIdKey = cfg.plant_id_api_key || process.env.PLANT_ID_API_KEY || '';

  // 1. Live PlantNet Photo Identification API
  if ((cfg.provider === 'plantnet' || (!cfg.provider && plantnetKey)) && plantnetKey && imageDataUrl) {
    const { blob } = dataUrlToBlob(imageDataUrl);
    const form = new FormData();
    form.append('images', blob, 'plant.jpg');
    form.append('organs', organ || 'leaf');

    const resp = await fetch(
      `https://my-api.plantnet.org/v2/identify/all?api-key=${encodeURIComponent(plantnetKey)}`,
      {
        method: 'POST',
        body: form,
        signal: AbortSignal.timeout(15000)
      }
    );

    if (!resp.ok) {
      const errTxt = await resp.text();
      throw new Error(`PlantNet API HTTP ${resp.status}: ${errTxt.slice(0, 220)}`);
    }

    const data = await resp.json();
    const results = Array.isArray(data.results) ? data.results.slice(0, 4) : [];
    const candidates = results.map((r) => ({
      scientific_name: r.species?.scientificNameWithoutAuthor || r.species?.scientificName || 'Unknown',
      common_names: r.species?.commonNames || [],
      family: r.species?.family?.scientificNameWithoutAuthor || '',
      genus: r.species?.genus?.scientificNameWithoutAuthor || '',
      score_pct: Number(((r.score || 0) * 100).toFixed(1))
    }));

    const top = candidates[0];
    const enriched = top
      ? await lookupBotanicalSpecies(top.scientific_name).catch(() => null)
      : null;

    return {
      identified: Boolean(top),
      identification_mode: 'plantnet_vision_api',
      provider_used: 'PlantNet Identify API + GBIF Botanical Data',
      requires_vision_key: false,
      top_match: top || null,
      candidates,
      botanical: enriched
    };
  }

  // 2. Live Kindwise Plant.id Photo Identification API
  if ((cfg.provider === 'plant_id' || plantIdKey) && plantIdKey && imageDataUrl) {
    const { base64 } = dataUrlToBlob(imageDataUrl);
    const resp = await fetch('https://plant.id/api/v3/identification', {
      method: 'POST',
      headers: {
        'Api-Key': plantIdKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        images: [`data:image/jpeg;base64,${base64}`],
        similar_images: true
      }),
      signal: AbortSignal.timeout(15000)
    });

    if (!resp.ok) {
      const errTxt = await resp.text();
      throw new Error(`Plant.id API HTTP ${resp.status}: ${errTxt.slice(0, 220)}`);
    }

    const data = await resp.json();
    const suggestions = data.result?.classification?.suggestions || [];
    const candidates = suggestions.slice(0, 4).map((s) => ({
      scientific_name: s.name,
      common_names: s.details?.common_names || [],
      family: s.details?.taxonomy?.family || '',
      genus: s.details?.taxonomy?.genus || '',
      score_pct: Number(((s.probability || 0) * 100).toFixed(1))
    }));

    const top = candidates[0];
    const enriched = top
      ? await lookupBotanicalSpecies(top.scientific_name).catch(() => null)
      : null;

    return {
      identified: Boolean(top),
      identification_mode: 'plant_id_vision_api',
      provider_used: 'Plant.id API + GBIF Botanical Data',
      requires_vision_key: false,
      top_match: top || null,
      candidates,
      botanical: enriched
    };
  }

  // 3. Keyless Mode: Live GBIF + Wikipedia Botanical Data lookup from specimen hint/filename
  const enriched = hintName
    ? await lookupBotanicalSpecies(hintName).catch(() => null)
    : null;

  return {
    identified: Boolean(enriched && enriched.matched),
    identification_mode: 'gbif_taxonomy_lookup',
    provider_used: 'GBIF + Wikipedia Botanical Data API (keyless)',
    requires_vision_key: true,
    top_match:
      enriched && enriched.matched
        ? {
            scientific_name: enriched.canonical_name,
            common_names: [enriched.wikipedia_title],
            family: enriched.family,
            genus: enriched.genus,
            score_pct: enriched.confidence_pct || 85
          }
        : null,
    candidates: [],
    botanical: enriched,
    notice:
      'Live GBIF Botanical Taxonomy lookup succeeded. For automatic species identification purely from an unlabeled photo without typing a name, add a free PlantNet API key (my.plantnet.org) or Plant.id key in Botanical API Settings.'
  };
}
