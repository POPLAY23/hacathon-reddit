import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const ENV_PATH = path.join(ROOT_DIR, '.env');
const OUT_DIR = path.join(ROOT_DIR, 'public', 'sfx', 'poseidon');
const API_URL = 'https://api.elevenlabs.io/v1/sound-generation';

const forceRegen = process.argv.includes('--force');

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
    filename: 'poseidon_ambience.mp3',
    duration_seconds: 8.0,
    text: 'Deep underwater sunken Atlantis ocean floor ambience, muffled abyssal water currents, low distant oceanic pressure rumble and gentle slow rising air bubbles, seamless loopable natural underwater atmosphere, no music, no voices',
  },
  {
    filename: 'poseidon_trident_charge.mp3',
    duration_seconds: 0.7,
    text: 'Rising underwater whirlpool vortex charge up, spinning water swirling rapidly around a heavy metal trident submerged in deep ocean, crisp arcade boss windup SFX, no music, no melody',
  },
  {
    filename: 'poseidon_trident_swirl.mp3',
    duration_seconds: 1.6,
    text: 'Heavy metal trident swirling rapidly through deep ocean water, intense churning whirlpool vortex water whoosh and submerged spinning turbulence splitting in three directions, arcade boss attack sound effect, no music, no instruments',
  },
  {
    filename: 'poseidon_trident_catch.mp3',
    duration_seconds: 0.6,
    text: 'Crisp muffled underwater metallic catch clang with short pressurized water splash as a bronze trident snaps into a hand underwater, game SFX, no music',
  },
  {
    filename: 'poseidon_trident_command.mp3',
    duration_seconds: 0.8,
    text: 'Forceful underwater bronze trident sweeping slash through deep water with muffled metallic ring and turbulent water swirl, arcade boss command SFX, no music',
  },
  {
    filename: 'poseidon_fish_wave.mp3',
    duration_seconds: 1.6,
    text: 'Large surging school of fish rushing fast through deep underwater current, powerful ocean wave swoosh with rapid fin fluttering and trailing bubble stream, arcade boss attack SFX, no music, no melody',
  },
  {
    filename: 'poseidon_earthshaker_slam.mp3',
    duration_seconds: 1.4,
    text: 'Massive heavy underwater seismic impact slamming into ocean floor, muffled depth-charge bass boom followed by crumbling submerged marble rocks, boss slam SFX, no music',
  },
  {
    filename: 'poseidon_riptide_jet.mp3',
    duration_seconds: 2.2,
    text: 'Powerful roaring horizontal underwater riptide water jet current blasting across deep sea, intense pressurized torrent water stream with tumbling debris whoosh, game boss SFX, no music',
  },
  {
    filename: 'poseidon_debris_break.mp3',
    duration_seconds: 0.7,
    text: 'Punchy muffled underwater shatter of terracotta pottery and bronze shield with sharp cavitation bubble snap, crisp arcade destruction SFX, no music',
  },
  {
    filename: 'poseidon_awaken.mp3',
    duration_seconds: 1.5,
    text: 'Deep ocean tectonic pressure swell and surging underwater abyssal vortex buildup, intense dark sea storm awakening SFX, no music, no instruments',
  },
  {
    filename: 'poseidon_phase2_roar.mp3',
    duration_seconds: 2.0,
    text: 'Colossal monstrous ancient sea god roaring underwater with huge booming abyssal shockwave and raging ocean current eruption, epic boss phase 2 transformation SFX, no music',
  },
  {
    filename: 'poseidon_defeat.mp3',
    duration_seconds: 2.0,
    text: 'Dramatic deep underwater boss defeat implosion followed by giant booming cavitation burst and rushing upward torrent of bubbles, arcade boss victory SFX, no music',
  },
  {
    filename: 'poseidon_thunder.mp3',
    duration_seconds: 1.4,
    text: 'Distant muffled underwater ocean surface thunder rumble reverberating down into deep sea water, subtle atmospheric storm SFX, no music',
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

  console.log('Done! Poseidon SFX ready in public/sfx/poseidon/');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
