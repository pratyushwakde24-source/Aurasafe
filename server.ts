import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import { createServer as createViteServer } from 'vite';
import {
  addBeacon,
  addContact,
  addSafetyEvent,
  addTranscript,
  addViewer,
  createSession,
  deleteContact,
  getSessionByCode,
  getSnapshotByCode,
  listAllEvidence,
  listContacts,
  listSessions,
  loadDb,
  removeViewer,
  saveEvidence,
  updateSession,
  updateSessionStatus,
} from './server/db';
import { addSseClient, broadcastToSession, removeSseClient } from './server/sse';
import { generateDialogueReply, generateIncidentSummary, getAiMode } from './server/ai-server';
import { classifySentiment, containsCodePhrase } from './src/lib/ai/sentiment';
import { PERSONAS } from './src/lib/ai/personas';
import { PersonaId, SafetyEventType } from './src/lib/types';

export function createApp() {
  loadDb();
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  // Favicon route to prevent browser /favicon.ico 404 noise
  app.get('/favicon.ico', (_req, res) => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#080B10"/><path d="M16 6l8 3.5v6.2c0 5-3.4 9.1-8 10.3-4.6-1.2-8-5.3-8-10.3V9.5L16 6z" fill="none" stroke="#E11D48" stroke-width="2.2"/><circle cx="16" cy="15.5" r="2.5" fill="#F43F5E"/></svg>`;
    res.setHeader('Content-Type', 'image/svg+xml');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(svg);
  });

  // Config & mode
  app.get('/api/config', (_req, res) => {
    res.json({
      mode: getAiMode(),
      simulationOnly: true,
      appName: 'AuraSafe',
    });
  });

  // Trusted contacts
  app.get('/api/contacts', (_req, res) => {
    res.json({ contacts: listContacts() });
  });

  app.post('/api/contacts', (req, res) => {
    const { name, relation, avatarColor } = req.body ?? {};
    if (!name || typeof name !== 'string' || name.trim().length < 2) {
      res.status(400).json({ error: 'Contact name is required.' });
      return;
    }
    const contact = addContact({
      name,
      relation: typeof relation === 'string' ? relation : 'Trusted Friend',
      avatarColor: typeof avatarColor === 'string' ? avatarColor : undefined,
    });
    res.status(201).json({ contact });
  });

  app.delete('/api/contacts/:id', (req, res) => {
    const removed = deleteContact(req.params.id);
    if (!removed) {
      res.status(404).json({ error: 'Contact not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // Evidence Vault list
  app.get('/api/evidence', (_req, res) => {
    res.json({ evidence: listAllEvidence() });
  });

  // Sessions list
  app.get('/api/sessions', (_req, res) => {
    res.json({ sessions: listSessions() });
  });

  // Create session
  app.post('/api/session', (req, res) => {
    const { persona, codePhrase } = req.body ?? {};
    const validPersona: PersonaId =
      persona === 'linda' || persona === 'alex' || persona === 'maya' ? persona : 'maya';
    const snapshot = createSession({
      persona: validPersona,
      codePhrase: typeof codePhrase === 'string' ? codePhrase : undefined,
    });
    res.status(201).json(snapshot);
  });

  // Get session snapshot
  app.get('/api/session/:code', (req, res) => {
    const snapshot = getSnapshotByCode(req.params.code);
    if (!snapshot) {
      res.status(404).json({ error: 'Session not found.' });
      return;
    }
    res.json(snapshot);
  });

  // Update session preferences
  app.patch('/api/session/:code', (req, res) => {
    const { persona, stealthMode, codePhrase } = req.body ?? {};
    const updated = updateSession(req.params.code, { persona, stealthMode, codePhrase });
    if (!updated) {
      res.status(404).json({ error: 'Session not found.' });
      return;
    }
    if (stealthMode === true) {
      const ev = addSafetyEvent(req.params.code, 'STEALTH_ACTIVATED', {
        skin: 'calculator',
      });
      broadcastToSession(req.params.code, 'event', ev);
    }
    broadcastToSession(req.params.code, 'session', updated);
    res.json({ session: updated });
  });

  // Location + battery beacon
  app.post('/api/session/:code/beacon', (req, res) => {
    const { lat, lon, accuracy, batteryPct, landmark } = req.body ?? {};
    if (typeof lat !== 'number' || typeof lon !== 'number') {
      res.status(400).json({ error: 'lat and lon numbers are required.' });
      return;
    }
    try {
      const beacon = addBeacon(req.params.code, { lat, lon, accuracy, batteryPct, landmark });
      broadcastToSession(req.params.code, 'beacon', beacon);
      res.status(201).json({ beacon });
    } catch (err) {
      res.status(404).json({ error: (err as Error).message });
    }
  });

  // Safety event
  app.post('/api/session/:code/event', (req, res) => {
    const { type, payload } = req.body ?? {};
    const allowedTypes: SafetyEventType[] = [
      'CODE_PHRASE',
      'SOS_TRIGGER',
      'CHECKIN_MISSED',
      'STEALTH_ACTIVATED',
      'GUARDIAN_NOTIFIED',
      'ESCALATION',
      'SESSION_STARTED',
      'SESSION_RESOLVED',
      'CHECKIN_ARMED',
      'CHECKIN_DISMISSED',
      'CALL_STARTED',
      'CALL_ENDED',
    ];
    if (!allowedTypes.includes(type)) {
      res.status(400).json({ error: 'Invalid safety event type.' });
      return;
    }
    try {
      const ev = addSafetyEvent(req.params.code, type, payload ?? {});
      broadcastToSession(req.params.code, 'event', ev);
      res.status(201).json({ event: ev });
    } catch (err) {
      res.status(404).json({ error: (err as Error).message });
    }
  });

  // Transcript line with auto sentiment + code-phrase detection
  app.post('/api/session/:code/transcript', (req, res) => {
    const { speaker, persona, text } = req.body ?? {};
    if (!text || typeof text !== 'string') {
      res.status(400).json({ error: 'text is required.' });
      return;
    }
    const session = getSessionByCode(req.params.code);
    if (!session) {
      res.status(404).json({ error: 'Session not found.' });
      return;
    }
    const role = speaker === 'AI' || speaker === 'AMBIENT' ? speaker : 'USER';
    const validPersona: PersonaId | undefined =
      persona === 'linda' || persona === 'alex' || persona === 'maya'
        ? persona
        : role === 'AI'
        ? session.persona
        : undefined;
    const result = classifySentiment(text);
    const entry = addTranscript(req.params.code, {
      speaker: role,
      persona: validPersona,
      text,
      sentiment: result.sentiment,
    });
    broadcastToSession(req.params.code, 'transcript', entry);

    let triggeredSos = false;
    if (role !== 'AI') {
      const phraseMatched = containsCodePhrase(text, session.codePhrase);
      if (phraseMatched || result.sentiment === 'DISTRESSED') {
        if (phraseMatched) {
          const ev = addSafetyEvent(req.params.code, 'CODE_PHRASE', {
            reason: 'code_phrase',
            phrase: session.codePhrase,
            text,
            speaker: role,
          });
          broadcastToSession(req.params.code, 'event', ev);
        }

        if (session.status !== 'SOS' && session.status !== 'ESCALATED' && session.status !== 'RESOLVED') {
          const updated = updateSessionStatus(req.params.code, 'SOS');
          broadcastToSession(req.params.code, 'session', updated);
          const sosEv = addSafetyEvent(req.params.code, 'SOS_TRIGGER', {
            reason: phraseMatched ? 'code_phrase' : 'distress_keyword',
            phrase: phraseMatched ? session.codePhrase : result.matchedTerms.join(', '),
            text,
            speaker: role,
          });
          broadcastToSession(req.params.code, 'event', sosEv);
          triggeredSos = true;
        }
      }
    }

    res.status(201).json({ transcript: entry, sentiment: result, triggeredSos });
  });

  // Check-in timer lifecycle
  app.post('/api/session/:code/checkin', (req, res) => {
    const { action, durationMin } = req.body ?? {};
    const session = getSessionByCode(req.params.code);
    if (!session) {
      res.status(404).json({ error: 'Session not found.' });
      return;
    }

    try {
      if (action === 'arm') {
        const ev = addSafetyEvent(req.params.code, 'CHECKIN_ARMED', { durationMin: durationMin ?? 10 });
        broadcastToSession(req.params.code, 'event', ev);
        res.json({ session, event: ev });
        return;
      }
      if (action === 'due') {
        const updated = updateSessionStatus(req.params.code, 'CHECK_IN_DUE');
        broadcastToSession(req.params.code, 'session', updated);
        res.json({ session: updated });
        return;
      }
      if (action === 'dismiss') {
        const updated =
          session.status === 'CHECK_IN_DUE'
            ? updateSessionStatus(req.params.code, 'ACTIVE')
            : session;
        const ev = addSafetyEvent(req.params.code, 'CHECKIN_DISMISSED', {});
        broadcastToSession(req.params.code, 'session', updated);
        broadcastToSession(req.params.code, 'event', ev);
        res.json({ session: updated, event: ev });
        return;
      }
      if (action === 'missed') {
        const missedEv = addSafetyEvent(req.params.code, 'CHECKIN_MISSED', {
          note: 'Dead-man switch expired without dismissal.',
        });
        broadcastToSession(req.params.code, 'event', missedEv);
        const updated =
          session.status !== 'ESCALATED' ? updateSessionStatus(req.params.code, 'SOS') : session;
        const sosEv = addSafetyEvent(req.params.code, 'SOS_TRIGGER', {
          reason: 'missed_checkin',
        });
        broadcastToSession(req.params.code, 'session', updated);
        broadcastToSession(req.params.code, 'event', sosEv);
        res.json({ session: updated, event: sosEv });
        return;
      }
      res.status(400).json({ error: 'Invalid check-in action.' });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // Trigger SOS (validates state transitions and deduplicates rapid triggers)
  app.post('/api/session/:code/sos', (req, res) => {
    const { reason, detail } = req.body ?? {};
    const session = getSessionByCode(req.params.code);
    if (!session) {
      res.status(404).json({ error: 'Session not found.' });
      return;
    }
    if (session.status === 'RESOLVED') {
      res.status(409).json({
        error: 'Invalid session status transition: RESOLVED -> SOS. Start a new session for a new incident.',
      });
      return;
    }
    try {
      const snapshot = getSnapshotByCode(req.params.code)!;
      const nowMs = Date.now();
      const recentSos = [...snapshot.events]
        .reverse()
        .find(
          (e) =>
            e.type === 'SOS_TRIGGER' &&
            nowMs - new Date(e.createdAt).getTime() < 10_000
        );

      const wasActiveSos = session.status === 'SOS' || session.status === 'ESCALATED';
      if (wasActiveSos && recentSos) {
        res.json({ session, event: recentSos, deduplicated: true });
        return;
      }

      const updated = wasActiveSos ? session : updateSessionStatus(req.params.code, 'SOS');
      const latestBeacon = snapshot.beacons[snapshot.beacons.length - 1];
      const event = addSafetyEvent(req.params.code, 'SOS_TRIGGER', {
        reason: reason || 'manual_button',
        detail: detail || 'Silent SOS activated',
        landmark: latestBeacon?.landmark,
        simulation: true,
      });
      if (!wasActiveSos) {
        broadcastToSession(req.params.code, 'session', updated);
      }
      broadcastToSession(req.params.code, 'event', event);
      res.json({ session: updated, event, deduplicated: false });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // Escalate (Authorities simulation)
  app.post('/api/session/:code/escalate', (req, res) => {
    const { note } = req.body ?? {};
    const session = getSessionByCode(req.params.code);
    if (!session) {
      res.status(404).json({ error: 'Session not found.' });
      return;
    }
    if (session.status === 'RESOLVED') {
      res.status(409).json({
        error: 'Invalid session status transition: RESOLVED -> ESCALATED. Cannot escalate a resolved session.',
      });
      return;
    }
    try {
      if (session.status !== 'SOS' && session.status !== 'ESCALATED') {
        updateSessionStatus(req.params.code, 'SOS');
      }
      const updated = updateSessionStatus(req.params.code, 'ESCALATED');
      const event = addSafetyEvent(req.params.code, 'ESCALATION', {
        note: note || 'Simulated dispatch packet generated for guardian review.',
        simulation: true,
      });
      broadcastToSession(req.params.code, 'session', updated);
      broadcastToSession(req.params.code, 'event', event);
      res.json({ session: updated, event });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // Resolve session
  app.post('/api/session/:code/resolve', (req, res) => {
    const { note } = req.body ?? {};
    try {
      const updated = updateSessionStatus(req.params.code, 'RESOLVED');
      const event = addSafetyEvent(req.params.code, 'SESSION_RESOLVED', {
        note: note || 'User marked safe.',
      });
      broadcastToSession(req.params.code, 'session', updated);
      broadcastToSession(req.params.code, 'event', event);
      res.json({ session: updated, event });
    } catch (err) {
      res.status(404).json({ error: (err as Error).message });
    }
  });

  // Generate & store Evidence Vault item
  app.post('/api/session/:code/evidence', async (req, res) => {
    const snapshot = getSnapshotByCode(req.params.code);
    if (!snapshot) {
      res.status(404).json({ error: 'Session not found.' });
      return;
    }
    const { audioDurationSec, hasAudioBlob } = req.body ?? {};
    const transcriptLines = snapshot.transcripts;
    const formattedTranscript =
      transcriptLines.length > 0
        ? transcriptLines
            .map(
              (t) =>
                `[${new Date(t.createdAt).toLocaleTimeString('en-US', { hour12: false })}] ${t.speaker}: ${t.text}`
            )
            .join('\n')
        : `[${new Date().toLocaleTimeString('en-US', { hour12: false })}] SYSTEM: Session ${snapshot.session.code} closed with telemetry recorded.`;

    const summary = await generateIncidentSummary({
      sessionCode: snapshot.session.code,
      personaName: PERSONAS[snapshot.session.persona]?.name ?? 'Maya',
      beacons: snapshot.beacons,
      transcripts: snapshot.transcripts,
      events: snapshot.events,
      createdAt: snapshot.session.createdAt,
    });

    const item = saveEvidence(req.params.code, {
      audioDurationSec:
        typeof audioDurationSec === 'number'
          ? audioDurationSec
          : Math.max(
              30,
              Math.round(
                (Date.now() - new Date(snapshot.session.createdAt).getTime()) / 1000
              )
            ),
      transcript: formattedTranscript,
      aiSummary: summary.aiSummary,
      redactedSummary: summary.redactedSummary,
      severityScore: summary.severityScore,
      severityReason: summary.severityReason,
      provider: summary.provider,
      hasAudioBlob: Boolean(hasAudioBlob),
    });

    broadcastToSession(req.params.code, 'evidence', item);
    res.status(201).json({ evidence: item });
  });

  // SSE live stream
  app.get('/api/session/:code/stream', (req, res) => {
    const code = req.params.code.toUpperCase();
    const snapshot = getSnapshotByCode(code);
    if (!snapshot) {
      res.status(404).json({ error: 'Session not found.' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    const viewerName = String(req.query.viewer || 'Guardian');
    const viewerColor = String(req.query.color || '#22D3EE');
    const viewerId = `${viewerName.toLowerCase().replace(/[^a-z0-9]/g, '')}_${Math.random().toString(36).slice(2, 6)}`;

    const client = { id: viewerId, res };
    addSseClient(code, client);

    const updatedWithViewer = addViewer(code, { id: viewerId, name: viewerName, color: viewerColor });
    res.write(`event: init\ndata: ${JSON.stringify(getSnapshotByCode(code))}\n\n`);
    if (updatedWithViewer) {
      broadcastToSession(code, 'session', updatedWithViewer);
    }

    const keepAlive = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(keepAlive);
      }
    }, 20000);

    req.on('close', () => {
      clearInterval(keepAlive);
      removeSseClient(code, client);
      const afterLeave = removeViewer(code, viewerId);
      if (afterLeave) {
        broadcastToSession(code, 'session', afterLeave);
      }
    });
  });

  // AI Dialogue endpoint
  app.post('/api/dialogue', async (req, res) => {
    const { persona, history, userUtterance, isSilence } = req.body ?? {};
    const validPersona: PersonaId =
      persona === 'linda' || persona === 'alex' || persona === 'maya' ? persona : 'maya';
    const reply = await generateDialogueReply({
      persona: validPersona,
      history: Array.isArray(history) ? history : [],
      userUtterance: typeof userUtterance === 'string' ? userUtterance : '',
      isSilence: Boolean(isSilence),
    });
    res.json(reply);
  });

  return app;
}

async function startServer() {
  const app = createApp();
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  const PORT = Number(process.env.PORT || 3000);
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AuraSafe server running on http://localhost:${PORT} (AI mode: ${getAiMode()})`);
  });
}

// Only start server when executed directly (not imported by Vitest)
const isDirectRun =
  process.argv[1] &&
  (process.argv[1].endsWith('server.ts') || process.argv[1].endsWith('server.js'));
if (isDirectRun) {
  startServer().catch((err) => {
    console.error('Failed to start AuraSafe server:', err);
    process.exit(1);
  });
}
