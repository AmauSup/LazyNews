import {
  Body,
  ConflictException,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import {
  assertNever,
  CreateSourceInputSchema,
  SourceIdSchema,
  SourceListResponseSchema,
  SourceResponseSchema,
  UpdateSourceInputSchema,
  type CreateSourceInput,
  type SourceId,
  type SourceListResponseJson,
  type SourceResponseJson,
  type UpdateSourceInput,
} from '@lazynews/shared';
import { encodeResponse } from '../common/encode-response.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { toSourcePatch } from './source.input-mapper.js';
import { SourcePresenter } from './source.presenter.js';
import { SourcesRepository, type SourceWriteError } from './sources.repository.js';

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Flux d'une requête :
 *   corps JSON (unknown) → DTO d'entrée validé (zod) → dépôt → ligne de la base
 *   → presenter → DTO de sortie → encodage (Date → ISO) → JSON
 */
@Controller('sources')
export class SourcesController {
  constructor(private readonly sourcesRepository: SourcesRepository) {}

  /** Liste des médias avec leur activité des dernières 24 h. */
  @Get()
  async list(): Promise<SourceListResponseJson> {
    const since = new Date(Date.now() - ONE_DAY_MS);
    const rows = await this.sourcesRepository.findAllWithStats(since);
    return encodeResponse(SourceListResponseSchema, {
      since,
      sources: rows.map((row) => SourcePresenter.toListItem(row)),
    });
  }

  /** Détail d'un média. 404 s'il n'existe pas. */
  @Get(':id')
  async findOne(@Param('id', new ZodValidationPipe(SourceIdSchema)) id: SourceId): Promise<SourceResponseJson> {
    const source = await this.sourcesRepository.findById(id);
    if (source === null) throw new NotFoundException('Média introuvable');
    return encodeResponse(SourceResponseSchema, SourcePresenter.toResponse(source));
  }

  /** Ajoute un média. 409 si l'URL du flux existe déjà. */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(
    @Body(new ZodValidationPipe(CreateSourceInputSchema)) input: CreateSourceInput,
  ): Promise<SourceResponseJson> {
    const result = await this.sourcesRepository.create(input);
    if (!result.ok) throw toHttpError(result.error);
    return encodeResponse(SourceResponseSchema, SourcePresenter.toResponse(result.value));
  }

  /** Modifie un média (seulement les champs envoyés). 404 s'il n'existe pas. */
  @Patch(':id')
  async update(
    // L'identifiant de l'URL est validé et devient un SourceId (type branded)
    @Param('id', new ZodValidationPipe(SourceIdSchema)) id: SourceId,
    @Body(new ZodValidationPipe(UpdateSourceInputSchema)) patch: UpdateSourceInput,
  ): Promise<SourceResponseJson> {
    const result = await this.sourcesRepository.update(id, toSourcePatch(patch));
    if (!result.ok) throw toHttpError(result.error);
    return encodeResponse(SourceResponseSchema, SourcePresenter.toResponse(result.value));
  }
}

/** Erreur métier → erreur HTTP (switch exhaustif). */
function toHttpError(error: SourceWriteError): Error {
  switch (error) {
    case 'NOT_FOUND':
      return new NotFoundException('Média introuvable');
    case 'DUPLICATE_FEED_URL':
      return new ConflictException('Un média utilise déjà cette URL de flux');
    default:
      // Tous les cas sont traités : ici `error` est de type never
      return assertNever(error);
  }
}
