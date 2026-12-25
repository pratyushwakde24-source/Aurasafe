import dialogueTrees from '../../fixtures/dialogue-trees.json';
import { DialogueHistoryItem, DialogueResult, PersonaId } from '../types';
import { z } from 'zod';

export const DialogueOutputSchema = z.object({
  line: z.string().min(4).max(400),
  emotionalTone: z.enum(['warm', 'urgent', 'protective', 'reassuring', 'calm']),
  shouldEscalate: z.boolean(),
});

interface TreeNode {
  id: string;
  priority: number;
  keywords: string[];
  line: string;
  tone: DialogueResult['emotionalTone'];
  shouldEscalate: boolean;
  stage: number;
  quickReplies: string[];
}

interface PersonaTree {
  opener: {
    line: string;
    tone: DialogueResult['emotionalTone'];
    stage: number;
    quickReplies: string[];
  };
  silenceFallback: {
    line: string;
    tone: DialogueResult['emotionalTone'];
    stage: number;
    quickReplies: string[];
  };
  nodes: TreeNode[];
}

const TREES = dialogueTrees as Record<PersonaId, PersonaTree>;

export function getOpenerLine(persona: PersonaId): DialogueResult {
  const tree = TREES[persona] ?? TREES.maya;
  return {
    line: tree.opener.line,
    emotionalTone: tree.opener.tone,
    shouldEscalate: false,
    nodeId: `${persona}_opener`,
    provider: 'mock',
    quickReplies: tree.opener.quickReplies,
    arcStage: tree.opener.stage,
  };
}

export function getSilenceFallbackLine(persona: PersonaId): DialogueResult {
  const tree = TREES[persona] ?? TREES.maya;
  return {
    line: tree.silenceFallback.line,
    emotionalTone: tree.silenceFallback.tone,
    shouldEscalate: false,
    nodeId: `${persona}_silence_fallback`,
    provider: 'mock',
    quickReplies: tree.silenceFallback.quickReplies,
    arcStage: tree.silenceFallback.stage,
  };
}

export function nextLineMock(
  persona: PersonaId,
  history: DialogueHistoryItem[],
  userUtterance: string,
  options?: { isSilence?: boolean }
): DialogueResult {
  const tree = TREES[persona] ?? TREES.maya;
  const trimmed = userUtterance.trim();

  if (options?.isSilence) {
    return getSilenceFallbackLine(persona);
  }

  if (!trimmed && history.length === 0) {
    return getOpenerLine(persona);
  }

  const normalized = trimmed.toLowerCase();
  const userTurnCount = history.filter((h) => h.speaker === 'USER').length + 1;

  // Score keyword nodes by priority + match count
  let bestNode: TreeNode | null = null;
  let bestScore = 0;

  for (const node of tree.nodes) {
    if (node.keywords.length === 0) continue;
    let matches = 0;
    for (const kw of node.keywords) {
      if (normalized.includes(kw.toLowerCase())) {
        matches += 1;
      }
    }
    if (matches > 0) {
      const score = node.priority + matches * 10;
      if (score > bestScore) {
        bestScore = score;
        bestNode = node;
      }
    }
  }

  if (bestNode) {
    // Ensure arc escalates toward "coming to get you" by turn 4-5 even on repeated mild lines
    const forceArcClosing =
      userTurnCount >= 4 &&
      !bestNode.line.toLowerCase().includes('coming to get you') &&
      !bestNode.id.endsWith('_safe');

    const line = forceArcClosing
      ? `${bestNode.line} I'm coming to get you right now—stay on the line.`
      : bestNode.line;

    return {
      line,
      emotionalTone: bestNode.tone,
      shouldEscalate: bestNode.shouldEscalate,
      nodeId: bestNode.id,
      provider: 'mock',
      quickReplies: bestNode.quickReplies,
      arcStage: forceArcClosing ? 5 : bestNode.stage,
    };
  }

  // Fallback progression guarantees reaching "coming to get you" within 5 exchanges
  const fallbackNode =
    userTurnCount >= 3
      ? tree.nodes.find((n) => n.id.endsWith('_default_late'))
      : tree.nodes.find((n) => n.id.endsWith('_default_early'));

  if (fallbackNode) {
    return {
      line: fallbackNode.line,
      emotionalTone: fallbackNode.tone,
      shouldEscalate: fallbackNode.shouldEscalate,
      nodeId: fallbackNode.id,
      provider: 'mock',
      quickReplies: fallbackNode.quickReplies,
      arcStage: fallbackNode.stage,
    };
  }

  return getSilenceFallbackLine(persona);
}
