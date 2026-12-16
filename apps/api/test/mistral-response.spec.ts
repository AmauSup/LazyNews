import { describe, expect, it } from 'vitest';
import { parseRetryAfter, parseSummaryCompletion } from '../src/summaries/mistral.client.js';

const completion = (content: unknown): unknown => ({
  id: 'cmpl-1',
  usage: { prompt_tokens: 812, completion_tokens: 95, total_tokens: 907 },
  object: 'chat.completion',
  choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content } }],
});

const summaryJson = JSON.stringify({ title: 'Hommage à Ginette Kolinka', summary: 'Un résumé.' });

describe('parseSummaryCompletion (réponse Mistral, donnée extérieure)', () => {
  it('lit un contenu sous forme de chaîne', () => {
    expect(parseSummaryCompletion(completion(summaryJson))).toEqual({
      ok: true,
      value: {
        summary: { title: 'Hommage à Ginette Kolinka', summary: 'Un résumé.' },
        usage: { promptTokens: 812, completionTokens: 95 },
      },
    });
  });

  it('lit un contenu découpé en morceaux de texte', () => {
    const chunks = [
      { type: 'text', text: summaryJson.slice(0, 10) },
      { type: 'text', text: summaryJson.slice(10) },
    ];
    expect(parseSummaryCompletion(completion(chunks))).toMatchObject({ ok: true });
  });

  it('rejette un contenu qui n’est pas du JSON', () => {
    expect(parseSummaryCompletion(completion('Voici le résumé : …'))).toMatchObject({
      ok: false,
      error: { kind: 'INVALID_RESPONSE' },
    });
  });

  it('rejette un JSON qui ne respecte pas le schéma', () => {
    expect(parseSummaryCompletion(completion(JSON.stringify({ title: '' })))).toMatchObject({
      ok: false,
      error: { kind: 'INVALID_RESPONSE' },
    });
  });

  it('rejette une réponse sans choix', () => {
    expect(parseSummaryCompletion({ choices: [] })).toMatchObject({ ok: false });
  });

  it('lit l’en-tête Retry-After', () => {
    expect(parseRetryAfter('30')).toBe(30);
    expect(parseRetryAfter(null)).toBeNull();
    expect(parseRetryAfter('demain')).toBeNull();
  });
});
