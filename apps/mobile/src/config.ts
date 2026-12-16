import { Platform } from 'react-native';
import { z } from 'zod';

/**
 * Configuration de l'appli, validée par zod comme côté API.
 * Expo remplace `process.env.EXPO_PUBLIC_*` à la compilation : il faut donc
 * lire chaque variable par son nom complet (pas de `process.env[nom]`).
 */
const ClientEnvSchema = z.object({
  EXPO_PUBLIC_API_URL: z
    .url({ protocol: /^https?$/ })
    // Sans variable : l'émulateur Android voit la machine hôte en 10.0.2.2
    .default(Platform.OS === 'android' ? 'http://10.0.2.2:3000' : 'http://localhost:3000'),
});

export const config = ClientEnvSchema.parse({
  EXPO_PUBLIC_API_URL: process.env.EXPO_PUBLIC_API_URL,
});
