import { GoogleGenAI } from '@google/genai';
import {
  DialogueHistoryItem,
  DialogueResult,
  LocationBeacon,
  PersonaId,
  SafetyEvent,
  TranscriptEvent,
} from '../src/lib/types';
import { PERSONAS } from '../src/lib/ai/personas';
import { DialogueOutputSchema, nextLineMock } from '../src/lib/ai/dialogue';
import { buildMockSummary, redactSensitiveText, SummaryResult } from '../src/lib/ai/summarize';

const GEMINI_MODEL = 'gemini-3.5-flash-lite';
const DEFAULT_GEMINI_TIMEOUT_MS = 15_000;

function getGeminiTimeoutMs(): number {
  const raw = Number(process.env.GEMINI_TIMEOUT_MS);
  return Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_GEMINI_TIMEOUT_MS;
}

async function withTimeout<T>(
  fn: (signal: AbortSignal) => Promise<T>,
  timeoutMs: number = getGeminiTimeoutMs()
): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new Error(`Gemini request timed out after ${timeoutMs}ms`));
    }, timeoutMs);
  });
  const fnPromise = fn(controller.signal);
  // Prevent unhandled rejections if the request settles after timing out.
  fnPromise.catch(() => {});
  try {
    return await Promise.race([fnPromise, timeoutPromise]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

function getProviderMode(): 'gemini' | 'mock' {
  const forced = (process.env.DEMO_MODE || '').toLowerCase();
  if (forced === 'mock') return 'mock';
  const key = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (key && key.trim().length > 8) return 'gemini';
  return 'mock';
}

export function getAiMode(): 'gemini' | 'mock' {
  return getProviderMode();
}

let cachedClient: GoogleGenAI | null = null;
function getClient(): GoogleGenAI | null {
  const key = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!key) return null;
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey: key,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedClient;
}

export async function generateDialogueReply(params: {
  persona: PersonaId;
  history: DialogueHistoryItem[];
  userUtterance: string;
  isSilence?: boolean;
}): Promise<DialogueResult> {
  const { persona, history, userUtterance, isSilence } = params;
  const mockFallback = nextLineMock(persona, history, userUtterance, { isSilence });

  if (getProviderMode() !== 'gemini' || isSilence || !userUtterance.trim()) {
    return mockFallback;
  }

  const ai = getClient();
  if (!ai) return mockFallback;

  const cfg = PERSONAS[persona] ?? PERSONAS.maya;
  const formattedHistory = history
    .slice(-8)
    .map((h) => `${h.speaker === 'USER' ? 'Caller' : cfg.name}: ${h.text}`)
    .join('\n');

  const prompt = [
    formattedHistory ? `Recent call transcript:\n${formattedHistory}` : 'Call just connected.',
    `Caller just said: "${userUtterance}"`,
    'Reply naturally as a caring human on a live phone call. Keep it under 2 short spoken sentences. Guide them toward lit public areas and reassure them you are coming to get them if they seem uneasy.',
  ].join('\n\n');

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const interaction = await withTimeout((signal) =>
        ai.interactions.create(
          {
            model: GEMINI_MODEL,
            input: prompt,
            system_instruction: cfg.systemPrompt,
            store: false,
            generation_config: { thinking_level: 'minimal' },
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: {
                type: 'object',
                properties: {
                  line: { type: 'string', description: 'Short spoken reply on the phone call.' },
                  emotionalTone: {
                    type: 'string',
                    enum: ['warm', 'urgent', 'protective', 'reassuring', 'calm'],
                  },
                  shouldEscalate: {
                    type: 'boolean',
                    description: 'True only if caller expresses acute danger or distress.',
                  },
                },
                required: ['line', 'emotionalTone', 'shouldEscalate'],
              },
            },
          },
          { signal }
        )
      );

      const raw = interaction.output_text?.trim();
      if (!raw) throw new Error('Empty Gemini response');
      const parsed = DialogueOutputSchema.parse(JSON.parse(raw));

      return {
        line: parsed.line,
        emotionalTone: parsed.emotionalTone,
        shouldEscalate: parsed.shouldEscalate,
        nodeId: 'gemini_live',
        provider: 'gemini',
        quickReplies: mockFallback.quickReplies,
        arcStage: Math.min(5, history.filter((h) => h.speaker === 'USER').length + 2),
      };
    } catch (err) {
      if (attempt === 1) {
        console.warn('Gemini dialogue fallback to mock tree:', (err as Error).message);
      }
    }
  }

  return mockFallback;
}

export async function generateIncidentSummary(params: {
  sessionCode: string;
  personaName: string;
  beacons: LocationBeacon[];
  transcripts: TranscriptEvent[];
  events: SafetyEvent[];
  createdAt: string;
}): Promise<SummaryResult> {
  const mockResult = buildMockSummary(params);
  if (getProviderMode() !== 'gemini' || params.transcripts.length === 0) {
    return mockResult;
  }

  const ai = getClient();
  if (!ai) return mockResult;

  const transcriptText = params.transcripts
    .map((t) => `${t.speaker}: ${t.text} [${t.sentiment}]`)
    .join('\n');
  const eventText = params.events.map((e) => `${e.type}: ${JSON.stringify(e.payload)}`).join('\n');
  const lastLandmark = params.beacons[params.beacons.length - 1]?.landmark || 'Unknown location';

  try {
    const interaction = await withTimeout((signal) =>
      ai.interactions.create(
        {
          model: GEMINI_MODEL,
          input: `Session ${params.sessionCode}. Last landmark: ${lastLandmark}.\n\nEvents:\n${eventText}\n\nTranscript:\n${transcriptText}`,
          system_instruction:
            'Summarize this personal safety session clearly in 3-4 concise factual sentences covering who, what, where, and timeline. Provide a severity score 1-10 and brief reasoning.',
          store: false,
          generation_config: { thinking_level: 'low' },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                aiSummary: { type: 'string' },
                severityScore: { type: 'integer' },
                severityReason: { type: 'string' },
              },
              required: ['aiSummary', 'severityScore', 'severityReason'],
            },
          },
        },
        { signal }
      )
    );

    const raw = interaction.output_text?.trim();
    if (!raw) return mockResult;
    const parsed = JSON.parse(raw) as {
      aiSummary: string;
      severityScore: number;
      severityReason: string;
    };
    return {
      aiSummary: parsed.aiSummary,
      redactedSummary: redactSensitiveText(parsed.aiSummary),
      severityScore: Math.max(1, Math.min(10, Math.round(parsed.severityScore))),
      severityReason: parsed.severityReason,
      provider: 'gemini',
    };
  } catch (err) {
    console.warn('Gemini summary fallback to mock:', (err as Error).message);
    return mockResult;
  }
}
