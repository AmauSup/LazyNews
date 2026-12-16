import { BadRequestException, type PipeTransform } from '@nestjs/common';
import { z } from 'zod';

/**
 * Valide une donnée entrante (corps, paramètre, query) avec un schéma zod.
 * Usage : @Body(new ZodValidationPipe(MonSchema)) body: z.output<typeof MonSchema>
 * En cas d'échec : HTTP 400 avec la liste des problèmes.
 */
export class ZodValidationPipe<S extends z.ZodType> implements PipeTransform<unknown, z.output<S>> {
  constructor(private readonly schema: S) {}

  transform(value: unknown): z.output<S> {
    const result = this.schema.safeParse(value);
    if (!result.success) {
      throw new BadRequestException({
        message: 'Requête invalide',
        issues: z.flattenError(result.error),
      });
    }
    return result.data;
  }
}
