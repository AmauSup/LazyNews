// Insère les médias de départ. Relançable sans risque : on ignore ceux déjà présents.
import { loadDotEnv, parseEnv } from '../config/env.js';
import { createDbClient } from './client.js';
import { sources, type NewSourceRow } from './schema.js';

/** `satisfies` vérifie la forme sans élargir le type du tableau. */
const SEED_SOURCES = [
  { name: 'Le Monde', feedUrl: 'https://www.lemonde.fr/rss/une.xml' },
  {
    name: 'Libération',
    feedUrl:
      'https://www.liberation.fr/arc/outboundfeeds/rss-all/collection/accueil-une/?outputType=xml',
  },
  { name: '20 Minutes', feedUrl: 'https://www.20minutes.fr/feeds/rss-une.xml' },
  { name: 'RFI', feedUrl: 'https://www.rfi.fr/fr/rss' },
  { name: 'France Inter', feedUrl: 'https://www.radiofrance.fr/franceinter/rss' },
  { name: 'franceinfo', feedUrl: 'https://www.franceinfo.fr/titres.rss' },
] as const satisfies readonly NewSourceRow[];

loadDotEnv();
const env = parseEnv(process.env);
const client = createDbClient(env.DATABASE_URL);
try {
  const inserted = await client.db
    .insert(sources)
    .values([...SEED_SOURCES])
    .onConflictDoNothing({ target: sources.feedUrl })
    .returning({ name: sources.name });
  console.log(`${inserted.length} média(s) ajouté(s) sur ${SEED_SOURCES.length}.`);
} finally {
  await client.close();
}
