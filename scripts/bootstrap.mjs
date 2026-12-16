// Prépare l'environnement local : .env, Postgres (Docker), build, migrations, seed.
import { execSync } from 'node:child_process';
import { copyFileSync, existsSync } from 'node:fs';

const run = (command) => execSync(command, { stdio: 'inherit' });

if (!existsSync('.env')) {
  copyFileSync('.env.example', '.env');
  console.log('.env créé à partir de .env.example');
}
run('docker compose up -d --wait');
run('pnpm build');
run('pnpm db:migrate');
run('pnpm db:seed');
console.log('\nPrêt ! Lancez maintenant : pnpm dev');
