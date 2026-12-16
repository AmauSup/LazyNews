// Déclenche la lecture des flux sur l'API (POST /ingest) et affiche un résumé lisible.
// L'API doit tourner : `pnpm dev` dans un autre terminal.
const apiUrl = process.env.API_URL ?? 'http://localhost:3000';

let response;
try {
  response = await fetch(`${apiUrl}/ingest`, { method: 'POST' });
} catch {
  console.error(`\n✖ Impossible de joindre l'API sur ${apiUrl}.`);
  console.error("  Lancez-la d'abord dans un autre terminal :  pnpm dev\n");
  process.exit(1);
}

if (!response.ok) {
  console.error(`\n✖ L'API a répondu HTTP ${response.status} :`);
  console.error(await response.text());
  process.exit(1);
}

const report = await response.json();
console.log('\nLecture des flux terminée :\n');
for (const source of report.sources) {
  if (source.status === 'success') {
    console.log(`  ✔ ${source.sourceName.padEnd(14)} ${source.inserted} nouveau(x) sur ${source.found}`);
  } else {
    console.log(`  ✖ ${source.sourceName.padEnd(14)} ${source.error.code} (${source.error.message})`);
  }
}
const { assigned, eventsCreated } = report.clustering;
console.log(`\n  ${assigned} article(s) regroupé(s), ${eventsCreated} nouveau(x) sujet(s).`);
console.log('  Les résumés Mistral se génèrent en arrière-plan (voir GET /summaries/usage).\n');
