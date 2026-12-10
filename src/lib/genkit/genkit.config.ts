/**
 * Copyright 2024 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *      http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import { genkit } from 'genkit';
import { enableFirebaseTelemetry } from '@genkit-ai/firebase';
import { googleAI, vertexAI } from '@genkit-ai/google-genai';

// Your web app's Firebase configuration
const firebaseConfig = {
  // ...
  projectId: 'genkit-learn',
  // ...
};

export const getProjectId = () => firebaseConfig.projectId;

/**
 * Vertex region for genkit-learn (override: VERTEX_LOCATION env).
 * This project gets 404 on global + gemini-2.5-flash; gemini-3.5-flash works in asia-southeast1.
 */
export const VERTEX_LOCATION =
  process.env.VERTEX_LOCATION?.trim() || 'asia-southeast1';

/** Match prompts/*.prompt — must be a model your project can call in VERTEX_LOCATION. */
export const VERTEX_GEMINI_MODEL =
  process.env.VERTEX_GEMINI_MODEL?.trim() || 'vertexai/gemini-3.5-flash';

/**
 * API key from [Google AI Studio](https://aistudio.google.com/apikey) — separate quota from Vertex.
 * Set GEMINI_API_KEY (or GOOGLE_GENAI_API_KEY) when Vertex returns 429 RESOURCE_EXHAUSTED.
 */
export const GEMINI_API_KEY =
  process.env.GEMINI_API_KEY?.trim() ||
  process.env.GOOGLE_GENAI_API_KEY?.trim() ||
  '';

/** Used by itineraryFlow prompt calls (overrides dotprompt model). */
export const GENERATION_MODEL =
  process.env.GENKIT_GENERATION_MODEL?.trim() ||
  (GEMINI_API_KEY ? 'googleai/gemini-2.5-flash' : VERTEX_GEMINI_MODEL);

enableFirebaseTelemetry({ projectId: getProjectId() });

const plugins = [
  vertexAI({
    projectId: getProjectId(),
    location: VERTEX_LOCATION,
  }),
];

if (GEMINI_API_KEY) {
  plugins.push(googleAI({ apiKey: GEMINI_API_KEY }));
}

if (process.env.NODE_ENV !== 'production') {
  console.log(
    `[genkit] generation model: ${GENERATION_MODEL} | vertex: ${VERTEX_LOCATION} | embedding: vertex`,
  );
}

export const ai = genkit({ plugins });
