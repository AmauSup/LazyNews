import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { ENV, type Env } from './config/env.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  // L'appli web (Expo) tourne sur un autre port : on autorise le CORS
  app.enableCors();
  const env = app.get<Env>(ENV);
  await app.listen(env.PORT);
  Logger.log(`API démarrée sur http://localhost:${String(env.PORT)}`, 'Bootstrap');
}

await bootstrap();
