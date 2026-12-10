import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** @param {string[]} jsonPaths */
function imageHostnamesFromData(jsonPaths) {
  const hostnames = new Set();
  for (const jsonPath of jsonPaths) {
    const absolute = path.join(__dirname, jsonPath);
    if (!fs.existsSync(absolute)) continue;
    const rows = JSON.parse(fs.readFileSync(absolute, 'utf8'));
    if (!Array.isArray(rows)) continue;
    for (const row of rows) {
      const url = row?.imageUrl;
      if (typeof url !== 'string' || !url.startsWith('https://')) continue;
      try {
        hostnames.add(new URL(url).hostname);
      } catch {
        // skip malformed URLs
      }
    }
  }
  return hostnames;
}

/** Hosts used by codelab samples / Gemini output (not always in legacy JSON). */
const staticHostnames = [
  'rstr.in',
  'storage.googleapis.com',
  'thumb.wikimedia.org',
  'upload.wikimedia.org',
  'images.unsplash.com',
  'visitjawatengah.jatengprov.go.id',
];

const dataHostnames = imageHostnamesFromData([
  'src/data/activities.json',
  'src/data/destinations.json',
]);

const allHostnames = [
  ...new Set([...staticHostnames, ...dataHostnames]),
].sort();

/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    serverActions: {
      bodySizeLimit: '5mb',
    },
  },
  images: {
    remotePatterns: allHostnames.map((hostname) => ({
      protocol: 'https',
      hostname,
    })),
  },
};

export default nextConfig;