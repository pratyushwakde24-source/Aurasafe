import keywordsFixture from '../../fixtures/distress-keywords.json';
import { Sentiment } from '../types';

export interface SentimentResult {
  sentiment: Sentiment;
  score: number;
  matchedTerms: string[];
}

export function classifySentiment(text: string): SentimentResult {
  const normalized = text.toLowerCase().trim();
  if (!normalized) {
    return { sentiment: 'CALM', score: 0, matchedTerms: [] };
  }

  const matchedDistressed = keywordsFixture.distressed.filter((k) =>
    normalized.includes(k.toLowerCase())
  );
  if (matchedDistressed.length > 0) {
    return {
      sentiment: 'DISTRESSED',
      score: Math.min(10, 6 + matchedDistressed.length * 2),
      matchedTerms: matchedDistressed,
    };
  }

  const matchedUneasy = keywordsFixture.uneasy.filter((k) =>
    normalized.includes(k.toLowerCase())
  );
  if (matchedUneasy.length > 0) {
    return {
      sentiment: 'UNEASY',
      score: Math.min(6, 3 + matchedUneasy.length),
      matchedTerms: matchedUneasy,
    };
  }

  const matchedCalm = keywordsFixture.calm.filter((k) =>
    normalized.includes(k.toLowerCase())
  );
  return {
    sentiment: 'CALM',
    score: matchedCalm.length > 0 ? 1 : 2,
    matchedTerms: matchedCalm,
  };
}

export function containsCodePhrase(text: string, codePhrase: string): boolean {
  const normText = text.toLowerCase().replace(/[^a-z0-9\s]/g, '').trim();
  const normPhrase = codePhrase.toLowerCase().replace(/[^a-z0-9\s]/g, '').trim();
  if (!normPhrase) return false;
  return normText.includes(normPhrase);
}
