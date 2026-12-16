/**
 * GÉNÉRIQUE : un même contrat d'accès aux données pour toutes les entités.
 * T est le type d'une ligne, TId le type (branded) de son identifiant :
 * un Repository<SourceRow, SourceId> refuse donc un ArticleId dans findById.
 */
export interface Repository<T, TId> {
  findAll(): Promise<T[]>;
  findById(id: TId): Promise<T | null>;
}
