import { Global, Module } from '@nestjs/common';
import { ENV, loadDotEnv, parseEnv, type Env } from './env.js';

/** Module global : l'environnement validé est injectable partout via @Inject(ENV). */
@Global()
@Module({
  providers: [
    {
      provide: ENV,
      useFactory: (): Env => {
        loadDotEnv();
        return parseEnv(process.env);
      },
    },
  ],
  exports: [ENV],
})
export class ConfigModule {}
