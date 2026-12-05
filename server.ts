import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

// Strictly whitelisted built-in inspection samples so users can test real Gemini vision immediately
const SAMPLE_IMAGES: Record<string, { filePath: string; label: string }> = {
  'clean-sack': {
    filePath: path.resolve(__dirname, 'src/assets/images/sample_clean_sack_1796450857209.jpg'),
    label: 'Wheat Sacks on Wooden Pallet',
  },
  'damaged-corner': {
    filePath: path.resolve(__dirname, 'src/assets/images/sample_damaged_corner_1796450857853.jpg'),
    label: 'Gnawed Grain Sack & Damp Wall Corner',
  },
};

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
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function resolveLocationCoords(
  rawLocation: string
): Promise<{ lat: number; lon: number; label: string }> {
  const cleaned = rawLocation.trim().toLowerCase().replace(/,\s*bihar$/i, '').trim();
  if (BIHAR_COORDINATES[cleaned]) {
    return BIHAR_COORDINATES[cleaned];
  }

  for (const [key, value] of Object.entries(BIHAR_COORDINATES)) {
    if (cleaned.includes(key)) {
      return value;
    }
  }

  // Fallback to Open-Meteo geocoding
  const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
    rawLocation.trim()
  )}&count=1&countryCode=IN`;
  const geoRes = await fetch(geoUrl, { signal: AbortSignal.timeout(5000) });
  if (geoRes.ok) {
    const geoJson = (await geoRes.json()) as {
      results?: Array<{ latitude: number; longitude: number; name: string; admin1?: string }>;
    };
    const first = geoJson.results?.[0];
    if (first) {
      return {
        lat: first.latitude,
        lon: first.longitude,
        label: first.admin1 ? `${first.name}, ${first.admin1}` : first.name,
      };
    }
  }

  // Default to Patna if lookup fails
  return BIHAR_COORDINATES.patna;
}

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '12mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/weather', async (req, res) => {
    const location = typeof req.query.location === 'string' && req.query.location.trim()
      ? req.query.location.trim()
      : 'Patna';

    try {
      const coords = await resolveLocationCoords(location);
      const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${coords.lat}&longitude=${coords.lon}&current=temperature_2m,relative_humidity_2m`;
      const response = await fetch(weatherUrl, { signal: AbortSignal.timeout(6000) });
      if (!response.ok) {
        return res.status(502).json({
          error: `Weather provider returned status ${response.status}.`,
          locationLabel: coords.label,
        });
      }

      const data = (await response.json()) as {
        current?: { temperature_2m?: number; relative_humidity_2m?: number };
      };

      if (
        typeof data.current?.temperature_2m !== 'number' ||
        typeof data.current?.relative_humidity_2m !== 'number'
      ) {
        return res.status(502).json({
          error: 'Weather reading was incomplete.',
          locationLabel: coords.label,
        });
      }

      return res.json({
        tempC: Math.round(data.current.temperature_2m * 10) / 10,
        humidityPct: Math.round(data.current.relative_humidity_2m),
        locationLabel: coords.label,
        source: 'live-api',
        updatedAt: new Date().toLocaleTimeString('en-IN', {
          hour: '2-digit',
          minute: '2-digit',
        }),
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to reach weather service';
      return res.status(503).json({
        error: message,
        offline: true,
      });
    }
  });

  app.post('/api/inspect-photo', async (req, res) => {
    try {
      const { imageBase64, mimeType, sampleId, crop, zoneName } = req.body as {
        imageBase64?: string;
        mimeType?: string;
        sampleId?: string;
        crop?: string;
        zoneName?: string;
      };

      let base64Data = imageBase64;
      let resolvedMime = mimeType || 'image/jpeg';
      let imageLabel = 'Uploaded Storage Photo';

      if (sampleId && SAMPLE_IMAGES[sampleId]) {
        const sample = SAMPLE_IMAGES[sampleId];
        if (!fs.existsSync(sample.filePath)) {
          return res.status(404).json({ error: 'Sample inspection image file was not found.' });
        }
        base64Data = fs.readFileSync(sample.filePath).toString('base64');
        resolvedMime = 'image/jpeg';
        imageLabel = sample.label;
      }

      if (!base64Data || typeof base64Data !== 'string') {
        return res.status(400).json({ error: 'Please upload a photo or choose a sample image to inspect.' });
      }

      // Strip data URL prefix if present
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
        findings?: Array<{ issue: string; severity: 'Low' | 'Moderate' | 'High'; confidencePct: number; area: string }>;
        recommendedSteps?: string[];
      };

      const normalizedStatus =
        parsed.status === 'High Risk' || parsed.status === 'Watch' || parsed.status === 'Safe'
          ? parsed.status
          : 'Watch';

      return res.json({
        status: normalizedStatus,
        summary: parsed.summary || 'Photo inspection completed.',
        findings: Array.isArray(parsed.findings) ? parsed.findings : [],
        recommendedSteps: Array.isArray(parsed.recommendedSteps) ? parsed.recommendedSteps : [],
        analyzedAt: new Date().toLocaleTimeString('en-IN', {
          hour: '2-digit',
          minute: '2-digit',
        }),
        imageLabel,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Photo inspection failed.';
      return res.status(500).json({ error: message });
    }
  });

  app.post('/api/diagnose', async (req, res) => {
    try {
      const {
        zoneName,
        crop,
        location,
        score,
        level,
        burstCount,
        isNightWindow,
        humidityPct,
        tempC,
        pirMotionDetected,
        photoStatus,
      } = req.body as {
        zoneName?: string;
        crop?: string;
        location?: string;
        score?: number;
        level?: string;
        burstCount?: number;
        isNightWindow?: boolean;
        humidityPct?: number;
        tempC?: number;
        pirMotionDetected?: boolean;
        photoStatus?: string | null;
      };

      const ai = getGeminiClient();
      const prompt = `Summarize this grain storage alert in plain, friendly English for a farmer in ${location || 'Bihar'}.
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

      return res.json({
        diagnosis: parsed.diagnosis || '',
        immediateFix: parsed.immediateFix || '',
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'AI diagnosis failed.';
      return res.status(500).json({ error: message });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`GuardTheFarm server running on http://0.0.0.0:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
