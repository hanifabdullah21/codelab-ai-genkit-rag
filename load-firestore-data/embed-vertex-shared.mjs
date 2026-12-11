import { GoogleAuth } from 'google-auth-library';

export const MODEL_ID = 'gemini-embedding-001';
export const OUTPUT_DIMENSIONALITY = 768;
export const TASK_TYPE = 'RETRIEVAL_DOCUMENT';

export function getEmbedConfig(argv) {
  const projectId =
    argv.slice(2).find((a) => a && !a.startsWith('-'))?.trim() ||
    process.env.GOOGLE_CLOUD_PROJECT?.trim() ||
    process.env.GCLOUD_PROJECT?.trim() ||
    'genkit-learn';

  const location = process.env.VERTEX_LOCATION?.trim() || 'asia-southeast1';
  const delayMs = Number(process.env.EMBED_BATCH_DELAY_MS ?? 300);
  const force = process.env.EMBED_FORCE === '1' || argv.includes('--force');

  return { projectId, location, delayMs, force };
}

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function hasValidEmbedding(row) {
  const values = row?.embedding?._values;
  return (
    Array.isArray(values) &&
    values.length === OUTPUT_DIMENSIONALITY &&
    values.every((n) => typeof n === 'number')
  );
}

export async function getAccessToken() {
  const auth = new GoogleAuth({
    scopes: ['https://www.googleapis.com/auth/cloud-platform'],
  });
  const client = await auth.getClient();
  const token = await client.getAccessToken();
  if (!token.token) {
    throw new Error(
      'No access token. Set GOOGLE_APPLICATION_CREDENTIALS to a service account JSON with Vertex access.',
    );
  }
  return token.token;
}

/**
 * @param {object} opts
 * @param {string} opts.accessToken
 * @param {string} opts.projectId
 * @param {string} opts.location
 * @param {string} opts.text
 */
export async function embedText({ accessToken, projectId, location, text }) {
  const host =
    location === 'global'
      ? 'aiplatform.googleapis.com'
      : `${location}-aiplatform.googleapis.com`;
  const url = `https://${host}/v1/projects/${projectId}/locations/${location}/publishers/google/models/${MODEL_ID}:predict`;

  const body = {
    instances: [
      {
        content: text,
        task_type: TASK_TYPE,
      },
    ],
    parameters: {
      outputDimensionality: OUTPUT_DIMENSIONALITY,
    },
  };

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  const payload = await res.json();
  if (!res.ok) {
    const msg =
      payload?.error?.message || JSON.stringify(payload).slice(0, 500);
    throw new Error(`Vertex embed ${res.status}: ${msg}`);
  }

  const values = payload?.predictions?.[0]?.embeddings?.values;
  if (!Array.isArray(values) || values.length !== OUTPUT_DIMENSIONALITY) {
    throw new Error(
      `Unexpected embedding shape: got ${values?.length ?? 'none'} values`,
    );
  }
  return values;
}

function isRetryableEmbedError(err) {
  const msg = err instanceof Error ? err.message : String(err);
  const cause = err instanceof Error && err.cause ? String(err.cause) : '';
  const combined = `${msg} ${cause}`;
  if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) return true;
  if (combined.includes('fetch failed')) return true;
  if (combined.includes('EADDRNOTAVAIL')) return true;
  if (combined.includes('ECONNRESET')) return true;
  if (combined.includes('ETIMEDOUT')) return true;
  if (combined.includes('socket hang up')) return true;
  return false;
}

/**
 * @param {Parameters<typeof embedText>[0]} opts
 * @param {number} [maxRetries]
 */
export async function embedTextWithRetry(opts, maxRetries = 5) {
  const backoffMs = [2000, 5000, 15000, 30000, 60000];
  let lastErr;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await embedText(opts);
    } catch (err) {
      lastErr = err;
      if (!isRetryableEmbedError(err) || attempt === maxRetries) {
        throw err;
      }
      const wait = backoffMs[attempt] ?? 60000;
      console.warn(
        `\n  retry ${attempt + 1}/${maxRetries} in ${wait / 1000}s (${err.message?.slice(0, 80) ?? err})…`,
      );
      await sleep(wait);
    }
  }
  throw lastErr;
}

/**
 * @param {object} opts
 * @param {string} opts.inputPath
 * @param {string} opts.outputPath
 * @param {string} opts.label — e.g. "places" | "activities"
 * @param {(row: object) => string} opts.getText
 * @param {(row: object) => string} opts.getId
 */
export async function runEmbeddingJob({
  inputPath,
  outputPath,
  label,
  getText,
  getId,
  projectId,
  location,
  delayMs,
  force,
}) {
  const fs = await import('fs');
  const path = await import('path');

  if (!fs.existsSync(inputPath)) {
    throw new Error(`Input not found: ${inputPath}`);
  }

  const source = JSON.parse(fs.readFileSync(inputPath, 'utf8'));
  if (!Array.isArray(source)) {
    throw new Error(`${label}: input must be a JSON array`);
  }

  const outDir = path.dirname(outputPath);
  fs.mkdirSync(outDir, { recursive: true });

  let out = source;
  if (fs.existsSync(outputPath) && !force) {
    out = JSON.parse(fs.readFileSync(outputPath, 'utf8'));
    if (!Array.isArray(out) || out.length !== source.length) {
      console.warn(`Existing ${label} output length mismatch; rebuilding from source`);
      out = structuredClone(source);
    }
  } else {
    out = structuredClone(source);
  }

  console.log(
    `Project: ${projectId} | location: ${location} | ${label}: ${out.length} | force: ${force}`,
  );

  const accessToken = await getAccessToken();
  let embedded = 0;
  let skipped = 0;

  for (let i = 0; i < out.length; i++) {
    const row = out[i];
    const text = getText(row);

    if (!row.embedding || typeof row.embedding !== 'object') {
      row.embedding = { _values: [] };
    }

    if (!force && hasValidEmbedding(row)) {
      skipped++;
      continue;
    }

    const id = getId(row);
    if (!text) {
      console.warn(`[${i + 1}/${out.length}] skip ${id}: empty text`);
      row.embedding._values = [];
      continue;
    }

    process.stdout.write(`[${i + 1}/${out.length}] embedding ${id}… `);
    try {
      row.embedding._values = await embedText({
        accessToken,
        projectId,
        location,
        text,
      });
      embedded++;
      console.log('ok');
    } catch (err) {
      console.log('FAILED');
      throw err;
    }

    fs.writeFileSync(outputPath, JSON.stringify(out, null, 2));
    if (delayMs > 0 && i < out.length - 1) {
      await sleep(delayMs);
    }
  }

  fs.writeFileSync(outputPath, JSON.stringify(out, null, 2));
  console.log(`Done. Wrote ${outputPath}`);
  console.log(`Embedded: ${embedded}, skipped (already valid): ${skipped}`);
}