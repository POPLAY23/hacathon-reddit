import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const ENV_PATH = path.join(ROOT_DIR, '.env');
const OUT_DIR = path.join(ROOT_DIR, 'public', 'sfx', 'kitsune');
const API_URL = 'https://api.elevenlabs.io/v1/sound-generation';

const forceRegen = process.argv.includes('--force');

/**
 * Lightweight zero-dependency .env parser (loads keys without overwriting existing process.env vars).
 */
function loadDotEnv(filePath) {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (key && !(key in process.env)) {
      process.env[key] = val;
    }
  }
}

loadDotEnv(ENV_PATH);

const apiKey = (process.env.ELEVENLABS_API_KEY || '').trim();
if (!apiKey) {
  console.error(
    'Error: ELEVENLABS_API_KEY is not set. Add ELEVENLABS_API_KEY=your_key to .env or export it in your environment.'
  );
  process.exit(1);
}

const SFX_SPECS = [
  {
    filename: 'kitsune_moon_launch.mp3',
    duration_seconds: 1.2,
    text: 'Mystical energy orb launch, deep air whoosh with subtle plasma hum, crisp cartoon sci-fi game sound effect, no music, no chimes, no bells',
  },
  {
    filename: 'kitsune_orb_laser.mp3',
    duration_seconds: 0.6,
    text: 'Narrow high-energy plasma laser zap, sharp quick electric beam discharge, arcade boss attack sound effect, no music, no melody',
  },
  {
    filename: 'kitsune_orb_charge.mp3',
    duration_seconds: 0.5,
    text: 'Short rising energy charge hum, focused sci-fi power buildup, crisp game SFX, no musical instruments',
  },
  {
    filename: 'kitsune_phase2_burst.mp3',
    duration_seconds: 1.5,
    text: 'Powerful spirit energy shockwave and wind roar, fierce fox-like energy burst, boss phase transition SFX, no music, no instruments',
  },
  {
    filename: 'kitsune_wood_collapse.mp3',
    duration_seconds: 1.0,
    text: 'Heavy collapsing wooden building structure crashing down, massive splintering timber beams snapping and crunching with tumbling wooden debris and deep rumble, dramatic crisp game sound effect, no music, no voices',
  },
];

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });

  for (const spec of SFX_SPECS) {
    const outPath = path.join(OUT_DIR, spec.filename);
    if (!forceRegen && fs.existsSync(outPath)) {
      console.log(`SKIP ${spec.filename} (already exists; pass --force to overwrite)`);
      continue;
    }

    console.log(`GEN  ${spec.filename} (${spec.duration_seconds}s)...`);
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: {
        'xi-api-key': apiKey,
        'Content-Type': 'application/json',
        Accept: 'audio/mpeg',
      },
      body: JSON.stringify({
        text: spec.text,
        duration_seconds: spec.duration_seconds,
        prompt_influence: 0.45,
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`ElevenLabs API error for ${spec.filename}: HTTP ${res.status} ${errText.slice(0, 300)}`);
    }

    const arrayBuf = await res.arrayBuffer();
    const buf = Buffer.from(arrayBuf);
    fs.writeFileSync(outPath, buf);
    console.log(`OK   ${spec.filename} (${buf.length.toLocaleString()} bytes)`);
  }

  console.log('Done! Kitsune SFX ready in public/sfx/kitsune/');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
