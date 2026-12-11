/**
 * Embed `description` for each activity via Vertex AI gemini-embedding-001 (768-dim).
 *
 * Input:  data-origin/activities.json
 * Output: data-embedding/activities.json
 *
 * Usage (repo root):
 *   export GOOGLE_APPLICATION_CREDENTIALS=/path/to/service-account.json
 *   npm run embed:activities
 *   npm run embed:activities -- genkit-learn
 *
 * Or from load-firestore-data/:
 *   node embed-activities.mjs [PROJECT_ID]
 *
 * Env: VERTEX_LOCATION, EMBED_BATCH_DELAY_MS, EMBED_FORCE=1, --force
 */

import path from 'path';
import { fileURLToPath } from 'url';
import { getEmbedConfig, runEmbeddingJob } from './embed-vertex-shared.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const INPUT = path.join(__dirname, 'data-origin', 'activities.json');
const OUTPUT = path.join(__dirname, 'data-embedding', 'activities.json');

const { projectId, location, delayMs, force } = getEmbedConfig(process.argv);

runEmbeddingJob({
  inputPath: INPUT,
  outputPath: OUTPUT,
  label: 'activities',
  projectId,
  location,
  delayMs,
  force,
  getText: (row) =>
    typeof row.description === 'string' ? row.description.trim() : '',
  getId: (row) => row.ref ?? row.name ?? '?',
}).catch((err) => {
  console.error(err);
  process.exit(1);
});