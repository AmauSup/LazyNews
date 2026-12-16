import type { UpdateSourceInput } from '@lazynews/shared';
import type { SourcePatch } from './sources.repository.js';

/**
 * DTO d'entrée → modification pour la base.
 * zod type un champ partiel en `name?: string | undefined`, alors que SourcePatch
 * (Partial<…> avec exactOptionalPropertyTypes) n'accepte pas `undefined` explicite :
 * on ne recopie donc que les champs réellement fournis. Aucune assertion de type.
 */
export function toSourcePatch(input: UpdateSourceInput): SourcePatch {
  return {
    ...(input.name !== undefined && { name: input.name }),
    ...(input.feedUrl !== undefined && { feedUrl: input.feedUrl }),
    ...(input.isActive !== undefined && { isActive: input.isActive }),
  };
}
