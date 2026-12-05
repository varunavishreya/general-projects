import fs from 'fs';
import path from 'path';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  DEFAULT_STATE_NAME,
  findStateEntry,
  getDistrictsByState,
  listIndianStates,
} from './indiaDistricts';

export interface ApiResponse {
  status: number;
  body: Record<string, unknown>;
}

const SAMPLE_IMAGES: Record<string, { paths: string[]; label: string }> = {
  'clean-sack': {
    paths: [
      path.resolve(process.cwd(), 'public/samples/clean-sack.jpg'),
      path.resolve(process.cwd(), 'src/assets/images/sample_clean_sack_1796450857209.jpg'),
    ],
    label: 'Wheat Sacks on Wooden Pallet',
  },
  'damaged-corner': {
    paths: [
      path.resolve(process.cwd(), 'public/samples/damaged-corner.jpg'),
      path.resolve(process.cwd(), 'src/assets/images/sample_damaged_corner_1796450857853.jpg'),
    ],
    label: 'Gnawed Grain Sack & Damp Wall Corner',
  },
};

// Preserved Bihar quick-coordinate table for instant offline/reliable resolution
const BIHAR_COORDINATES: Record<string, { lat: number; lon: number; label: string }> = {
  patna: { lat: 25.5941, lon: 85.1376, label: 'Patna, Bihar' },
  gaya: { lat: 24.7914, lon: 85.0002, label: 'Gaya, Bihar' },
  muzaffarpur: { lat: 26.1209, lon: 85.3647, label: 'Muzaffarpur, Bihar' },
  bhagalpur: { lat: 25.2425, lon: 86.9842, label: 'Bhagalpur, Bihar' },
  darbhanga: { lat: 26.1542, lon: 85.8918, label: 'Darbhanga, Bihar' },
  purnia: { lat: 25.7771, lon: 87.4753, label: 'Purnia, Bihar' },
  nalanda: { lat: 25.1367, lon: 85.4436, label: 'Nalanda, Bihar' },
  begusarai: { lat: 25.4182, lon: 86.1272, label: 'Begusarai, Bihar' },
  arrah: { lat: 25.556, lon: 84.6603, label: 'Arrah (Bhojpur), Bihar' },
  bhojpur: { lat: 25.556, lon: 84.6603, label: 'Bhojpur, Bihar' },
  samastipur: { lat: 25.8629, lon: 85.781, label: 'Samastipur, Bihar' },
  saran: { lat: 25.78, lon: 84.747, label: 'Saran (Chhapra), Bihar' },
  vaishali: { lat: 25.6892, lon: 85.2094, label: 'Vaishali, Bihar' },
  katihar: { lat: 25.5419, lon: 87.5719, label: 'Katihar, Bihar' },
  munger: { lat: 25.3708, lon: 86.4734, label: 'Munger, Bihar' },
  saharsa: { lat: 25.8835, lon: 86.6006, label: 'Saharsa, Bihar' },
  rohtas: { lat: 24.9565, lon: 84.016, label: 'Rohtas (Sasaram), Bihar' },
  '800001': { lat: 25.6127, lon: 85.1376, label: 'Patna (800001), Bihar' },
  '823001': { lat: 24.7914, lon: 85.0002, label: 'Gaya (823001), Bihar' },
  '842001': { lat: 26.1209, lon: 85.3647, label: 'Muzaffarpur (842001), Bihar' },
  '812001': { lat: 25.2425, lon: 86.9842, label: 'Bhagalpur (812001), Bihar' },
};

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in the server environment.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      timeout: 40000,
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function normalizeAdminName(name: string): string {
  return name
    .toLowerCase()
    .replace(/^national capital territory of\s+/i, '')
    .replace(/\s+and\s+/g, ' ')
    .replace(/&/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function statesMatch(openMeteoAdmin1: string | undefined, targetState: string): boolean {
  if (!openMeteoAdmin1) return false;
  const a = normalizeAdminName(openMeteoAdmin1);
  const b = normalizeAdminName(targetState);
  if (a === b) return true;
  // Handle UTs such as "Andaman and Nicobar Islands" vs "Andaman and Nicobar"
  if (a.startsWith(b) || b.startsWith(a)) return true;
  return false;
}

const DISTRICT_GEO_ALIASES: Record<string, string> = {
  ahmednagar: 'Ahmadnagar',
  ahilyanagar: 'Ahmadnagar',
  osmanabad: 'Osmanabad',
  dharashiv: 'Osmanabad',
  'chhatrapati sambhajinagar': 'Aurangabad',
  prayagraj: 'Allahabad',
  ayodhya: 'Faizabad',
  gurugram: 'Gurgaon',
  narmadapuram: 'Hoshangabad',
  kalaburagi: 'Gulbarga',
  belagavi: 'Belgaum',
  shivamogga: 'Shimoga',
  tumakuru: 'Tumkur',
  vijayapura: 'Bijapur',
  mysuru: 'Mysore',
  ballari: 'Bellary',
  'bengaluru urban': 'Bengaluru',
  'bengaluru rural': 'Bengaluru',
  'mumbai city': 'Mumbai',
  'mumbai suburban': 'Mumbai',
  'east singhbhum': 'Jamshedpur',
  'west singhbhum': 'Chaibasa',
  'saraikela kharsawan': 'Seraikela',
  'north goa': 'Panaji',
  'south goa': 'Margao',
  'kamrup metropolitan': 'Guwahati',
  'east khasi hills': 'Shillong',
  'kaimur': 'Bhabua',
  'purbi champaran': 'Motihari',
  'east champaran': 'Motihari',
  'pashchim champaran': 'Bettiah',
  'west champaran': 'Bettiah',
};

async function searchOpenMeteoInState(
  query: string,
  targetState: string | null
): Promise<{ latitude: number; longitude: number; name: string; admin1?: string } | null> {
  const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
    query
  )}&count=10&countryCode=IN`;
  const geoRes = await fetch(geoUrl, { signal: AbortSignal.timeout(5000) });
  if (!geoRes.ok) return null;
  const geoJson = (await geoRes.json()) as {
    results?: Array<{ latitude: number; longitude: number; name: string; admin1?: string }>;
  };
  const candidates = geoJson.results ?? [];
  if (candidates.length === 0) return null;
  if (!targetState) return candidates[0];
  return candidates.find((c) => statesMatch(c.admin1, targetState)) ?? null;
}

export async function lookupIndianPincode(pincode: string): Promise<{
  pincode: string;
  district: string;
  state: string;
  postOffice: string;
  source: string;
} | null> {
  if (!/^\d{6}$/.test(pincode.trim())) return null;
  const res = await fetch(`https://api.postalpincode.in/pincode/${pincode.trim()}`, {
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) return null;
  const json = (await res.json()) as Array<{
    Status?: string;
    PostOffice?: Array<{ Name?: string; District?: string; State?: string }>;
  }>;
  const first = json?.[0];
  const po = first?.PostOffice?.[0];
  if (first?.Status !== 'Success' || !po?.District || !po?.State) {
    return null;
  }
  return {
    pincode: pincode.trim(),
    district: po.District,
    state: po.State,
    postOffice: po.Name || '',
    source: 'India Post Pincode Directory',
  };
}

export async function handleDistricts(query: {
  state?: string;
  pincode?: string;
}): Promise<ApiResponse> {
  const rawPin = typeof query.pincode === 'string' ? query.pincode.trim() : '';
  if (rawPin) {
    if (!/^\d{6}$/.test(rawPin)) {
      return {
        status: 400,
        body: { error: 'Please enter a valid 6-digit Indian pincode.' },
      };
    }
    try {
      const resolved = await lookupIndianPincode(rawPin);
      if (!resolved) {
        return {
          status: 404,
          body: { error: `Pincode ${rawPin} was not found in India Post directory.` },
        };
      }
      return { status: 200, body: resolved };
    } catch {
      return {
        status: 503,
        body: { error: 'Unable to verify pincode with India Post right now.' },
      };
    }
  }

  const rawState = typeof query.state === 'string' ? query.state.trim() : '';
  if (!rawState) {
    const states = listIndianStates();
    return {
      status: 200,
      body: {
        states,
        totalStates: states.length,
        defaultState: DEFAULT_STATE_NAME,
        source: 'Local Government Directory (LGD) & Census Administrative Reference',
      },
    };
  }

  const entry = getDistrictsByState(rawState);
  if (!entry) {
    return {
      status: 404,
      body: {
        error: `No administrative district records found for "${rawState}". Please select a valid Indian State or Union Territory.`,
      },
    };
  }

  return {
    status: 200,
    body: entry,
  };
}

export async function resolveLocationCoords(
  rawLocation: string,
  rawState?: string
): Promise<{ lat: number; lon: number; label: string; stateLabel: string }> {
  const trimmed = rawLocation.trim();
  const stateEntry = rawState ? findStateEntry(rawState) : null;
  const targetStateName = stateEntry?.name || 'Bihar';
  const cleaned = trimmed.toLowerCase().replace(/,\s*bihar$/i, '').trim();

  // Preserve fast Bihar lookup when in Bihar or matching Bihar preset
  if (targetStateName === 'Bihar') {
    if (BIHAR_COORDINATES[cleaned]) {
      return { ...BIHAR_COORDINATES[cleaned], stateLabel: 'Bihar' };
    }
    for (const [key, value] of Object.entries(BIHAR_COORDINATES)) {
      if (cleaned.includes(key)) {
        return { ...value, stateLabel: 'Bihar' };
      }
    }
  }

  // Handle 6-digit Indian pincode across any state via India Post
  let searchQuery = trimmed;
  let resolvedStateForGeo = targetStateName;
  if (/^\d{6}$/.test(trimmed)) {
    try {
      const pinInfo = await lookupIndianPincode(trimmed);
      if (pinInfo) {
        searchQuery = pinInfo.district;
        resolvedStateForGeo = pinInfo.state;
      }
    } catch {
      // Continue with geocoding fallback if India Post times out
    }
  }

  const candidateQueries: string[] = [searchQuery];
  const alias = DISTRICT_GEO_ALIASES[searchQuery.toLowerCase()];
  if (alias && alias.toLowerCase() !== searchQuery.toLowerCase()) {
    candidateQueries.push(alias);
  }
  if (/ahmed/i.test(searchQuery)) {
    candidateQueries.push(searchQuery.replace(/ahmed/gi, 'Ahmad'));
  }

  const strictStateTarget = stateEntry ? resolvedStateForGeo : rawState?.trim() || null;

  for (const q of candidateQueries) {
    const match = await searchOpenMeteoInState(q, strictStateTarget);
    if (match) {
      const stateLabel = match.admin1 || resolvedStateForGeo;
      return {
        lat: match.latitude,
        lon: match.longitude,
        label: stateLabel ? `${match.name}, ${stateLabel}` : match.name,
        stateLabel,
      };
    }
  }

  // If no strict state match was found and no explicit state was requested, accept best IN result
  if (!strictStateTarget) {
    const fallbackMatch = await searchOpenMeteoInState(searchQuery, null);
    if (fallbackMatch) {
      const stateLabel = fallbackMatch.admin1 || 'India';
      return {
        lat: fallbackMatch.latitude,
        lon: fallbackMatch.longitude,
        label: `${fallbackMatch.name}, ${stateLabel}`,
        stateLabel,
      };
    }
  }

  // Retry with state center if district spelling differs from Open-Meteo index
  if (stateEntry) {
    const stateMatch = await searchOpenMeteoInState(stateEntry.name, null);
    if (stateMatch) {
      return {
        lat: stateMatch.latitude,
        lon: stateMatch.longitude,
        label: `${trimmed}, ${stateEntry.name}`,
        stateLabel: stateEntry.name,
      };
    }
  }

  if (targetStateName === 'Bihar') {
    return { ...BIHAR_COORDINATES.patna, stateLabel: 'Bihar' };
  }

  throw new Error(`Could not resolve weather coordinates for "${trimmed}, ${targetStateName}".`);
}

export async function handleWeather(query: {
  location?: string;
  state?: string;
}): Promise<ApiResponse> {
  const location =
    typeof query.location === 'string' && query.location.trim()
      ? query.location.trim()
      : 'Patna';
  const state = typeof query.state === 'string' && query.state.trim() ? query.state.trim() : undefined;

  try {
    const coords = await resolveLocationCoords(location, state);
    const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${coords.lat}&longitude=${coords.lon}&current=temperature_2m,relative_humidity_2m`;
    const response = await fetch(weatherUrl, { signal: AbortSignal.timeout(6000) });
    if (!response.ok) {
      return {
        status: 502,
        body: {
          error: `Weather provider returned status ${response.status}.`,
          locationLabel: coords.label,
        },
      };
    }

    const data = (await response.json()) as {
      current?: { temperature_2m?: number; relative_humidity_2m?: number };
    };

    if (
      typeof data.current?.temperature_2m !== 'number' ||
      typeof data.current?.relative_humidity_2m !== 'number'
    ) {
      return {
        status: 502,
        body: {
          error: 'Weather reading was incomplete.',
          locationLabel: coords.label,
        },
      };
    }

    return {
      status: 200,
      body: {
        tempC: Math.round(data.current.temperature_2m * 10) / 10,
        humidityPct: Math.round(data.current.relative_humidity_2m),
        locationLabel: coords.label,
        stateLabel: coords.stateLabel,
        source: 'live-api',
        updatedAt: new Date().toLocaleTimeString('en-IN', {
          hour: '2-digit',
          minute: '2-digit',
        }),
      },
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to reach weather service';
    return {
      status: 503,
      body: {
        error: message,
        offline: true,
      },
    };
  }
}

export async function handleInspectPhoto(body: {
  imageBase64?: string;
  mimeType?: string;
  sampleId?: string;
  crop?: string;
  zoneName?: string;
}): Promise<ApiResponse> {
  try {
    const { imageBase64, mimeType, sampleId, crop, zoneName } = body ?? {};

    let base64Data = imageBase64;
    let resolvedMime = mimeType || 'image/jpeg';
    let imageLabel = 'Uploaded Storage Photo';

    if (sampleId && SAMPLE_IMAGES[sampleId]) {
      const sample = SAMPLE_IMAGES[sampleId];
      const existingPath = sample.paths.find((p) => fs.existsSync(p));
      if (!existingPath) {
        return {
          status: 404,
          body: { error: 'Sample inspection image file was not found.' },
        };
      }
      base64Data = fs.readFileSync(existingPath).toString('base64');
      resolvedMime = 'image/jpeg';
      imageLabel = sample.label;
    }

    if (!base64Data || typeof base64Data !== 'string') {
      return {
        status: 400,
        body: { error: 'Please upload a photo or choose a sample image to inspect.' },
      };
    }

    const cleanBase64 = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;

    const ai = getGeminiClient();
    const prompt = `You are helping a farmer inspect their grain storage room (${zoneName || 'Grain Storage'}, storing ${crop || 'Grain'}).
Look carefully at this photo of grain sacks, walls, or storage corners for:
1. Rodent gnaw marks or chewed holes in sacks/doors
2. Rodent droppings or spilled grain trails
3. Damp patches, water stains, or mold on walls, floor, or sacks
4. Cracks, gaps under doors, or structural damage pests can enter through

Use simple, clear English that a farmer with no technical background can act on immediately. Keep recommended steps practical and low-cost (wooden planks, wire mesh, neem/turmeric, re-bagging, midday airing).`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: resolvedMime,
              data: cleanBase64,
            },
          },
          { text: prompt },
        ],
      },
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            status: {
              type: Type.STRING,
              description: 'Must be exactly one of: Safe, Watch, High Risk',
            },
            summary: {
              type: Type.STRING,
              description: '1 to 2 plain-English sentences describing what the photo shows.',
            },
            findings: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  issue: { type: Type.STRING },
                  severity: {
                    type: Type.STRING,
                    description: 'Low, Moderate, or High',
                  },
                  confidencePct: { type: Type.INTEGER },
                  area: { type: Type.STRING },
                },
              },
            },
            recommendedSteps: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim()) as {
      status?: string;
      summary?: string;
      findings?: Array<{
        issue: string;
        severity: 'Low' | 'Moderate' | 'High';
        confidencePct: number;
        area: string;
      }>;
      recommendedSteps?: string[];
    };

    const normalizedStatus =
      parsed.status === 'High Risk' || parsed.status === 'Watch' || parsed.status === 'Safe'
        ? parsed.status
        : 'Watch';

    return {
      status: 200,
      body: {
        status: normalizedStatus,
        summary: parsed.summary || 'Photo inspection completed.',
        findings: Array.isArray(parsed.findings) ? parsed.findings : [],
        recommendedSteps: Array.isArray(parsed.recommendedSteps) ? parsed.recommendedSteps : [],
        analyzedAt: new Date().toLocaleTimeString('en-IN', {
          hour: '2-digit',
          minute: '2-digit',
        }),
        imageLabel,
      },
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Photo inspection failed.';
    return { status: 500, body: { error: message } };
  }
}

export async function handleDiagnose(body: {
  zoneName?: string;
  crop?: string;
  location?: string;
  state?: string;
  score?: number;
  level?: string;
  burstCount?: number;
  isNightWindow?: boolean;
  humidityPct?: number;
  tempC?: number;
  pirMotionDetected?: boolean;
  photoStatus?: string | null;
}): Promise<ApiResponse> {
  try {
    const {
      zoneName,
      crop,
      location,
      state,
      score,
      level,
      burstCount,
      isNightWindow,
      humidityPct,
      tempC,
      pirMotionDetected,
      photoStatus,
    } = body ?? {};

    const regionLabel =
      location && state
        ? `${location}, ${state}`
        : location || state || 'Bihar, India';

    const ai = getGeminiClient();
    const prompt = `Summarize this grain storage alert in plain, friendly English for a farmer in ${regionLabel}.
Storage zone: ${zoneName || 'Grain Room'}, Crop: ${crop || 'Wheat'}
Risk score: ${score ?? 0}/100 (${level || 'Safe'})
High-frequency acoustic bursts (scratching/squeaking): ${burstCount ?? 0} (Night Window active: ${Boolean(isNightWindow)})
Humidity: ${humidityPct ?? 55}%, Temperature: ${tempC ?? 26}°C
PIR Motion Sensor: ${pirMotionDetected ? 'Motion triggered' : 'Quiet'}
Latest Photo Check: ${photoStatus || 'Not checked'}

Return a concise 1-sentence reason explaining the risk and 1 immediate low-cost fix.`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            diagnosis: { type: Type.STRING },
            immediateFix: { type: Type.STRING },
          },
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim()) as {
      diagnosis?: string;
      immediateFix?: string;
    };

    return {
      status: 200,
      body: {
        diagnosis: parsed.diagnosis || '',
        immediateFix: parsed.immediateFix || '',
      },
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'AI diagnosis failed.';
    return { status: 500, body: { error: message } };
  }
}
