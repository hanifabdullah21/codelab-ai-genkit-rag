/**
 * Embed `knownFor` for each place via Vertex AI gemini-embedding-001 (768-dim).
 *
 * Input:  data/places.json
 * Output: data-embedding/places.json
 *
 * Usage (repo root):
 *   export GOOGLE_APPLICATION_CREDENTIALS=/path/to/service-account.json
 *   npm run embed:places
 *   npm run embed:places -- genkit-learn
 *
 * Or from load-firestore-data/:
 *   node embed-places.mjs [PROJECT_ID]
 *
 * Env: VERTEX_LOCATION, EMBED_BATCH_DELAY_MS, EMBED_FORCE=1, --force
 */

import path from 'path';
import { fileURLToPath } from 'url';
import { getEmbedConfig, runEmbeddingJob } from './embed-vertex-shared.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const INPUT = path.join(__dirname, 'data-origin', 'places.json');
const OUTPUT = path.join(__dirname, 'data-embedding', 'places.json');

const { projectId, location, delayMs, force } = getEmbedConfig(process.argv);

runEmbeddingJob({
  inputPath: INPUT,
  outputPath: OUTPUT,
  label: 'places',
  projectId,
  location,
  delayMs,
  force,
  getText: (row) =>
    typeof row.knownFor === 'string' ? row.knownFor.trim() : '',
  getId: (row) => row.ref ?? row.name ?? '?',
}).catch((err) => {
  console.error(err);
  process.exit(1);
});
