import { Global, Inject, Module, type OnApplicationShutdown } from '@nestjs/common';
import { ENV, type Env } from '../config/env.js';
import { createDbClient, type DbClient } from './client.js';

/** Jeton d'injection de la connexion : `@Inject(DB) db: Database`. */
export const DB = Symbol('DB');
const DB_CLIENT = Symbol('DB_CLIENT');

@Global()
@Module({
  providers: [
    {
      provide: DB_CLIENT,
      inject: [ENV],
      useFactory: (env: Env): DbClient => createDbClient(env.DATABASE_URL),
    },
    {
      provide: DB,
      inject: [DB_CLIENT],
      useFactory: (client: DbClient) => client.db,
    },
  ],
  exports: [DB],
})
export class DbModule implements OnApplicationShutdown {
  constructor(@Inject(DB_CLIENT) private readonly client: DbClient) {}

  async onApplicationShutdown(): Promise<void> {
    await this.client.close();
  }
}
