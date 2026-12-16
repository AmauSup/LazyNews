import type { SourceListItem, SourceResponse } from '@lazynews/shared';
import type { SourceRow } from '../db/schema.js';
import type { SourceWithStats } from './sources.repository.js';

/**
 * PRESENTER : transforme les données internes (lignes de la base) en DTO de sortie.
 * Il ne reçoit que les colonnes dont il a besoin (PICK) et construit la réponse
 * champ par champ : si une colonne interne est ajoutée à la table plus tard,
 * elle ne fuit pas dans l'API par accident.
 */
export const SourcePresenter = {
  toResponse(source: Pick<SourceRow, 'id' | 'name' | 'feedUrl' | 'isActive' | 'createdAt'>): SourceResponse {
    return {
      id: source.id,
      name: source.name,
      feedUrl: source.feedUrl,
      isActive: source.isActive,
      createdAt: source.createdAt,
    };
  },

  toListItem(source: SourceWithStats): SourceListItem {
    return {
      id: source.id,
      name: source.name,
      isActive: source.isActive,
      articlesLast24h: source.articlesLast24h,
    };
  },
};
