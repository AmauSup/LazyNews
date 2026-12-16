import { z } from 'zod';

/**
 * Une date traverse le réseau sous forme de chaîne ISO 8601, mais le code
 * manipule des objets Date. Le codec zod décrit les deux côtés :
 * - z.input<typeof IsoDateSchema>  → string (format JSON)
 * - z.output<typeof IsoDateSchema> → Date   (format utilisé dans le code)
 * `schema.decode(json)` transforme string → Date, `schema.encode(objet)` Date → string.
 */
export const IsoDateSchema = z.codec(z.iso.datetime({ offset: true }), z.date(), {
  decode: (iso) => new Date(iso),
  encode: (date) => date.toISOString(),
});
