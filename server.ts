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

const TTS_MODEL = 'gemini-3.8-flash-lite-tts';

// speechMetadata and speechConfig require v1beta (SDK >= 3.0 defaults to v1).
const ttsAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

async function synthesizeWithRetry(params: {
  text: string;
  voiceName: string;
  stylePrompt: string;
}) {
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      return await ttsAi.models.generateContent({
        model: TTS_MODEL,
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: params.text,
                speechMetadata: {
                  style: params.stylePrompt,
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {
                voiceName: params.voiceName,
              },
            },
          },
        },
      });
    } catch (err) {
      lastError = err;
      const status =
        typeof err === 'object' && err !== null && 'status' in err
          ? Number((err as { status?: unknown }).status)
          : 0;
      const isTransient = status >= 500 || status === 429 || status === 0;
      if (attempt === 0 && isTransient) {
        await new Promise((resolve) => setTimeout(resolve, 500));
        continue;
      }
      throw err;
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
    if (origin && allowedOrigins.has(origin)) {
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

    try {
      const response = await synthesizeWithRetry({
        text: validated.data.text,
        voiceName: profile.voiceName,
        stylePrompt: profile.stylePrompt,
      });

      const base64Audio =
        response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;

      if (!base64Audio) {
        res.status(502).json({
          error: 'Voice model returned no audio data. Please try again.',
        });
        return;
      }

      const durationSec = estimateWavDurationFromBase64(base64Audio);

      res.json({
        audioDataUrl: `data:audio/wav;base64,${base64Audio}`,
        mimeType: 'audio/wav',
        voiceName: profile.voiceName,
        voiceLabel: profile.label,
        durationSec,
      });
    } catch (err) {
      console.error('[TTS] Gemini voice synthesis failed:', err);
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
