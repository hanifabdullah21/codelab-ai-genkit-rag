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

import {
  Place,
  Destination,
  ItineraryFlowInput,
  ItineraryFlowOutput,
} from './types';

import {
  getActivitiesForDestination,
  placesRetriever,
} from './placesRetriever';
import { ai, GENERATION_MODEL } from './genkit.config';

import { z } from 'genkit';

/** Codelab = 3 cards; use ITINERARY_PLACES_LIMIT=3 when quota allows. */
const PLACES_RETRIEVE_LIMIT = Number(process.env.ITINERARY_PLACES_LIMIT ?? 1);

const GENERATE_PAUSE_MS = Number(
  process.env.ITINERARY_GENERATE_PAUSE_MS ?? 2500,
);

function isVertexRateLimitError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED');
}

async function withVertexRetry<T>(
  label: string,
  fn: () => Promise<T>,
): Promise<T> {
  const backoffMs = [10000, 30000, 60000, 120000];
  let lastErr: unknown;
  for (let attempt = 0; attempt <= backoffMs.length; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (!isVertexRateLimitError(err) || attempt === backoffMs.length) {
        throw err;
      }
      const wait = backoffMs[attempt];
      console.warn(
        `[${label}] Vertex 429 — waiting ${wait / 1000}s before retry (${attempt + 1}/${backoffMs.length})`,
      );
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
  }
  throw lastErr;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export const ItineraryGeneratorPromptInput = ai.defineSchema(
  'ItineraryGeneratorPromptInput',
  z.object({
    request: z.string(),
    place: z.string(),
    placeDescription: z.string(),
    activities: z.array(
      z.object({
        name: z.string(),
        description: z.string(),
        imageUrl: z.string().optional(),
      }),
    ),
  }),
);

const generateItinerary = async (request: string, place: Place) => {
  const activities = await getActivitiesForDestination(place.ref);

  const itineraryGenerator = await ai.prompt<
    typeof ItineraryGeneratorPromptInput,
    typeof Destination,
    z.ZodTypeAny
  >('itineraryGen');
  const response = await withVertexRetry(`itineraryGen:${place.name}`, () =>
    itineraryGenerator(
      {
        request,
        place: place.name,
        placeDescription: place.knownFor,
        activities,
      },
      { model: GENERATION_MODEL },
    ),
  );

  const destination = response.output;
  if (!destination) {
    return null;
  }
  destination.itineraryImageUrl = place.imageUrl;
  destination.placeRef = place.ref;
  return destination;
};

export const itineraryFlow = ai.defineFlow(
  {
    name: 'itineraryFlow',
    inputSchema: ItineraryFlowInput,
    outputSchema: ItineraryFlowOutput,
  },

  async (tripDetails) => {
    const imgDescription = '';
    // TODO: 2. Replace the line above with this:
    // const imgDescription = await ai.run('imgDescription', async () => {
    //   if (!tripDetails.imageUrls?.length) {
    //     return '';
    //   }
    //   console.log('Generating image description...');
    //   const imgDescriptionPrompt = await ai.prompt('imgDescription');
    //   const response = await withVertexRetry('imgDescription', () =>
    //     imgDescriptionPrompt(
    //       { imageUrls: tripDetails.imageUrls },
    //       { model: GENERATION_MODEL },
    //     ),
    //   );
    //   const text = response.text ?? '';
    //   console.log('Image description generated:', text);
    //   return text;
    // });

    const retrievalQuery = [tripDetails.request, imgDescription]
      .join('\n')
      .trim();
    if (!retrievalQuery) {
      throw new Error(
        'Request text is required for place retrieval (embedding query cannot be empty).',
      );
    }

    const places = await ai.run(
      'Retrieve matching places',
      { imgDescription, request: tripDetails.request },
      async () => {
        const docs = await withVertexRetry('placesRetriever', () =>
          ai.retrieve({
            retriever: placesRetriever,
            query: retrievalQuery,
            options: {
              limit: PLACES_RETRIEVE_LIMIT,
            },
          }),
        );
        return docs.map((doc) => {
          const data = doc.toJSON();
          const place: Place = {
            continent: '',
            country: '',
            imageUrl: '',
            knownFor: '',
            name: '',
            ref: '',
            tags: [],
            ...data.metadata,
          };
          if (data.content[0].text) {
            place.knownFor = data.content[0].text;
          }
          delete place.embedding;
          return place;
        });
      },
    );

    const itineraries: (Destination | null)[] = [];
    for (let i = 0; i < places.length; i++) {
      if (i > 0 && GENERATE_PAUSE_MS > 0) {
        await sleep(GENERATE_PAUSE_MS);
      }
      const place = places[i];
      const itinerary = await ai.run(`Generate itinerary #${i + 1}`, () =>
        generateItinerary(tripDetails.request, place),
      );
      itineraries.push(itinerary);
    }

    return itineraries.filter((itinerary) => itinerary !== null);
  },
);
