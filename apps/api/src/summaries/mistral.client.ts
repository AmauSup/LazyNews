import { err, ok, type Result } from '@lazynews/shared';
import { z } from 'zod';

/** Erreurs d'un appel à Mistral, en union discriminée sur `kind`. */
export type MistralError =
  | { readonly kind: 'NETWORK'; readonly message: string }
  | { readonly kind: 'HTTP'; readonly status: number; readonly body: string }
  | { readonly kind: 'INVALID_RESPONSE'; readonly message: string };

export function describeMistralError(error: MistralError): string {
  switch (error.kind) {
    case 'NETWORK':
      return `Mistral injoignable : ${error.message}`;
    case 'HTTP':
      return `Mistral a répondu HTTP ${error.status}${error.status === 429 ? ' (limite de requêtes)' : ''}`;
    case 'INVALID_RESPONSE':
      return `Réponse Mistral invalide : ${error.message}`;
  }
}

/** Article envoyé à Mistral pour résumer un événement. */
export interface SummaryInput {
  readonly sourceName: string;
  readonly title: string;
  readonly lead: string | null;
}

/** Ce qu'on demande à Mistral : un titre neutre et un résumé (validé par zod). */
export const GeneratedSummarySchema = z.object({
  title: z.string().trim().min(1).max(160),
  summary: z.string().trim().min(1).max(2000),
});
export type GeneratedSummary = z.infer<typeof GeneratedSummarySchema>;

/** Partie utile de la réponse /v1/chat/completions (le contenu peut être une chaîne ou des morceaux). */
const ChatCompletionSchema = z.object({
  choices: z
    .array(
      z.object({
        message: z.object({
          content: z.union([
            z.string(),
            z.array(z.object({ type: z.string(), text: z.string().optional() })),
          ]),
        }),
      }),
    )
    .min(1),
});

/** Réponse HTTP (unknown) → résumé validé. Fonction pure, testée sans réseau. */
export function parseSummaryCompletion(body: unknown): Result<GeneratedSummary, MistralError> {
  const completion = ChatCompletionSchema.safeParse(body);
  if (!completion.success) {
    return err({ kind: 'INVALID_RESPONSE', message: z.prettifyError(completion.error) });
  }
  const content = completion.data.choices[0]?.message.content ?? '';
  const text =
    typeof content === 'string'
      ? content
      : content.map((chunk) => (chunk.type === 'text' ? (chunk.text ?? '') : '')).join('');

  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return err({ kind: 'INVALID_RESPONSE', message: "Le contenu n'est pas du JSON" });
  }
  const summary = GeneratedSummarySchema.safeParse(json);
  if (!summary.success) {
    return err({ kind: 'INVALID_RESPONSE', message: z.prettifyError(summary.error) });
  }
  return ok(summary.data);
}

const MAX_ARTICLES_IN_PROMPT = 8;
const MAX_LEAD_IN_PROMPT = 400;
const REQUEST_TIMEOUT_MS = 30_000;

const SYSTEM_PROMPT = [
  "Tu es journaliste dans une rédaction française. On te donne plusieurs articles de médias différents sur un même événement.",
  'Réponds uniquement avec un objet JSON de la forme {"title": string, "summary": string} :',
  '- title : un titre neutre et informatif de 90 caractères maximum ;',
  "- summary : un résumé factuel de 2 à 4 phrases, en français, qui n'utilise que les informations des articles et signale les divergences éventuelles entre médias.",
].join('\n');

/** Ce dont SummaryService a besoin : une interface, pour pouvoir la simuler dans les tests. */
export interface EventSummarizer {
  summarizeEvent(articles: readonly SummaryInput[]): Promise<Result<GeneratedSummary, MistralError>>;
}

/**
 * Client Mistral minimal (fetch + zod). Le constructeur exige une clé :
 * sans MISTRAL_API_KEY, le client n'est pas créé du tout (voir SummariesModule),
 * il est donc impossible de l'appeler par erreur sans clé.
 */
export class MistralClient implements EventSummarizer {
  constructor(
    private readonly apiKey: string,
    private readonly model: string,
  ) {}

  async summarizeEvent(articles: readonly SummaryInput[]): Promise<Result<GeneratedSummary, MistralError>> {
    const userPrompt = articles
      .slice(0, MAX_ARTICLES_IN_PROMPT)
      .map((a) => `- [${a.sourceName}] ${a.title}${a.lead === null ? '' : ` — ${a.lead.slice(0, MAX_LEAD_IN_PROMPT)}`}`)
      .join('\n');

    let response: Response;
    try {
      response = await fetch('https://api.mistral.ai/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          model: this.model,
          temperature: 0.2,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            { role: 'user', content: `Articles :\n${userPrompt}` },
          ],
        }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (error: unknown) {
      return err({ kind: 'NETWORK', message: error instanceof Error ? error.message : String(error) });
    }
    if (!response.ok) {
      return err({ kind: 'HTTP', status: response.status, body: (await response.text()).slice(0, 500) });
    }
    let body: unknown;
    try {
      body = await response.json();
    } catch {
      return err({ kind: 'INVALID_RESPONSE', message: 'Réponse non JSON' });
    }
    return parseSummaryCompletion(body);
  }
}
