import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { validateCronExpression } from 'cron';
import { z } from 'zod';

/**
 * Variables d'environnement : elles viennent de l'extérieur, donc elles sont
 * validées par zod au démarrage. Si une variable manque ou est invalide,
 * l'API refuse de démarrer avec un message clair (pas d'erreur tardive).
 */
export const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  // process.env ne contient que des chaînes : z.coerce convertit en nombre
  PORT: z.coerce.number().int().min(1).max(65_535).default(3000),
  // Même variable en local (Docker) et sur Neon : seul le contenu change
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  INGEST_CRON: z
    .string()
    .default('*/30 * * * *')
    .refine((expression) => validateCronExpression(expression).valid, 'Expression cron invalide'),
  // Facultative : sans clé, les sujets sont regroupés mais pas résumés.
  // Une valeur vide (« MISTRAL_API_KEY= ») compte comme absente.
  MISTRAL_API_KEY: z
    .string()
    .optional()
    .transform((key) => (key === undefined || key.trim() === '' ? undefined : key.trim())),
  MISTRAL_MODEL: z.string().min(1).default('mistral-small-latest'),
  // Plafond de tokens (entrée + sortie) par jour : au-delà, plus de résumés jusqu'au lendemain
  MISTRAL_DAILY_TOKEN_BUDGET: z.coerce.number().int().positive().default(300_000),
});

/** Type déduit du schéma : jamais écrit à la main. */
export type Env = z.infer<typeof EnvSchema>;

/** Jeton d'injection NestJS pour récupérer l'environnement validé. */
export const ENV = Symbol('ENV');

/** Racine du monorepo, où se trouve le fichier .env (src/config ou dist/config → ../../../../). */
const ROOT_ENV_FILE = fileURLToPath(new URL('../../../../.env', import.meta.url));

/** Charge le .env racine s'il existe (en production, les variables viennent de l'hébergeur). */
export function loadDotEnv(file: string = ROOT_ENV_FILE): void {
  if (existsSync(file)) {
    process.loadEnvFile(file);
  }
}

/** Valide un objet d'environnement ; lève une erreur lisible s'il est invalide. */
export function parseEnv(source: NodeJS.ProcessEnv): Env {
  const result = EnvSchema.safeParse(source);
  if (!result.success) {
    throw new Error(`Variables d'environnement invalides :\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}
