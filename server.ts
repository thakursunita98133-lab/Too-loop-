import 'dotenv/config';
import { GoogleGenAI } from '@google/genai';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  estimateWavDurationFromBase64,
  resolveCharacterVoiceProfile,
  validateTtsRequestBody,
} from './src/engine/voiceProfiles.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const TTS_MODELS = ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts'] as const;
const MAX_TTS_CACHE_ENTRIES = 200;

// Audio TTS requires v1beta (SDK >= 3.0 defaults to v1).
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

interface TtsCacheEntry {
  audioDataUrl: string;
  voiceName: string;
  voiceLabel: string;
  durationSec: number;
}

const serverTtsCache = new Map<string, TtsCacheEntry>();
const inFlightServerTts = new Map<string, Promise<TtsCacheEntry>>();

function extractErrorStatus(err: unknown): number {
  if (typeof err === 'object' && err !== null && 'status' in err) {
    const s = Number((err as { status?: unknown }).status);
    if (Number.isFinite(s) && s > 0) return s;
  }
  const msg = err instanceof Error ? err.message : String(err ?? '');
  if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) return 429;
  if (msg.includes('404')) return 404;
  if (msg.includes('503') || msg.includes('500')) return 503;
  return 0;
}

async function synthesizeWithFailover(params: {
  text: string;
  voiceName: string;
  stylePrompt: string;
}): Promise<string> {
  const plan: Array<{ model: (typeof TTS_MODELS)[number]; delayBeforeMs: number }> = [
    { model: TTS_MODELS[0], delayBeforeMs: 0 },
    { model: TTS_MODELS[1], delayBeforeMs: 250 },
    { model: TTS_MODELS[0], delayBeforeMs: 1500 },
    { model: TTS_MODELS[1], delayBeforeMs: 1000 },
  ];

  let lastError: unknown;
  for (let i = 0; i < plan.length; i += 1) {
    const step = plan[i];
    if (step.delayBeforeMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, step.delayBeforeMs));
    }
    try {
      const interaction = await audioAi.interactions.create({
        model: step.model,
        input: [
          {
            type: 'text',
            text: params.text,
            annotations: [
              {
                type: 'speech_metadata',
                style: params.stylePrompt,
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              voice: params.voiceName,
            },
          ],
        },
        store: false,
      });

      const base64Audio = interaction.output_audio?.data;
      if (base64Audio) {
        return base64Audio;
      }
      lastError = new Error(`Model ${step.model} returned empty audio output.`);
    } catch (err) {
      lastError = err;
      const status = extractErrorStatus(err);
      const canRetryOrFailover =
        status === 429 || status === 404 || status >= 500 || status === 0;
      if (!canRetryOrFailover) {
        throw err;
      }
      console.warn(
        `[TTS] ${step.model} attempt ${i + 1} failed (status=${status || 'unknown'}), failing over...`
      );
    }
  }
  throw lastError;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    const allowedOrigins = new Set([
      'capacitor://localhost',
      'http://localhost',
      'https://localhost',
      'http://localhost:3000',
    ]);
    if (process.env.APP_URL) {
      allowedOrigins.add(process.env.APP_URL.replace(/\/+$/, ''));
    }
    if (origin && (allowedOrigins.has(origin) || origin.endsWith('.run.app'))) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      ttsConfigured: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  app.post('/api/tts/speak', async (req, res) => {
    const validated = validateTtsRequestBody(req.body);
    if (!validated.ok) {
      res.status(400).json({ error: validated.error });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({
        error: 'Voice generation service is not configured (missing GEMINI_API_KEY).',
      });
      return;
    }

    const profile = resolveCharacterVoiceProfile(
      validated.data.voiceStyle,
      validated.data.archetype,
      validated.data.expression
    );
    if (!profile) {
      res.status(400).json({ error: 'Selected voice style is silent.' });
      return;
    }

    const cacheKey = `${profile.voiceName}|${profile.stylePrompt}|${validated.data.text}`;
    const cached = serverTtsCache.get(cacheKey);
    if (cached) {
      res.json({
        ...cached,
        mimeType: 'audio/wav',
      });
      return;
    }

    try {
      let pending = inFlightServerTts.get(cacheKey);
      if (!pending) {
        pending = (async () => {
          const base64Audio = await synthesizeWithFailover({
            text: validated.data.text,
            voiceName: profile.voiceName,
            stylePrompt: profile.stylePrompt,
          });
          const durationSec = estimateWavDurationFromBase64(base64Audio);
          const entry: TtsCacheEntry = {
            audioDataUrl: `data:audio/wav;base64,${base64Audio}`,
            voiceName: profile.voiceName,
            voiceLabel: profile.label,
            durationSec,
          };
          if (serverTtsCache.size >= MAX_TTS_CACHE_ENTRIES) {
            const oldestKey = serverTtsCache.keys().next().value;
            if (oldestKey) serverTtsCache.delete(oldestKey);
          }
          serverTtsCache.set(cacheKey, entry);
          return entry;
        })();
        inFlightServerTts.set(cacheKey, pending);
        pending.finally(() => {
          inFlightServerTts.delete(cacheKey);
        });
      }

      const entry = await pending;
      res.json({
        ...entry,
        mimeType: 'audio/wav',
      });
    } catch (err) {
      const status = extractErrorStatus(err);
      console.error('[TTS] Gemini voice synthesis failed:', err);
      if (status === 429) {
        res.status(429).json({
          error: 'Voice server busy (rate limit). Please wait a few seconds and retry.',
        });
        return;
      }
      const message =
        err instanceof Error ? err.message : 'Unable to generate character voice right now.';
      res.status(502).json({
        error: `Character voice generation failed: ${message}`,
      });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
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

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`ToonCraft Studio server running on http://0.0.0.0:${port}`);
  });
}

void startServer();
