import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const ENV_PATH = path.join(ROOT_DIR, '.env');
const OUT_DIR = path.join(ROOT_DIR, 'public', 'sfx', 'thor');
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
    filename: 'thor_ambience.mp3',
    duration_seconds: 12.0,
    text: 'Dark Nordic mountain thunderstorm ambience, howling cold alpine storm wind with distant low rolling thunder rumbles and subtle icy sleet, seamless atmospheric game background loop, no music, no voices',
  },
  {
    filename: 'thor_mjolnir_telegraph.mp3',
    duration_seconds: 0.7,
    text: 'Heavy forged metal warhammer charging with crackling high-voltage electricity, rising magnetic hum and sharp static sparks, crisp action game boss telegraph SFX, no music',
  },
  {
    filename: 'thor_mjolnir_throw.mp3',
    duration_seconds: 1.0,
    text: 'Massive heavy iron warhammer hurled rapidly spinning through the air, fierce deep metallic whoosh wrapped in crackling thunder electricity, punchy action game SFX, no music',
  },
  {
    filename: 'thor_mjolnir_apex.mp3',
    duration_seconds: 0.7,
    text: 'Sharp high-voltage electric lightning burst and radial spark snap explosion, crisp arcade boss attack sound effect, no music, no melody',
  },
  {
    filename: 'thor_mjolnir_deflect.mp3',
    duration_seconds: 0.5,
    text: 'Crisp resonant metallic anvil clang ricochet with a brief electric spark, bullet bouncing off divine forged hammer metal, game SFX, no music',
  },
  {
    filename: 'thor_mjolnir_catch.mp3',
    duration_seconds: 0.5,
    text: 'Heavy iron warhammer slamming solidly back into an armored leather gauntlet with a deep weighty thud and tiny spark, game SFX, no music',
  },
  {
    filename: 'thor_skyfall_telegraph.mp3',
    duration_seconds: 0.8,
    text: 'Sizzling overhead thundercloud static electricity buildup with ominous rising storm rumble before a lightning strike, game warning SFX, no music',
  },
  {
    filename: 'thor_thunder_strike.mp3',
    duration_seconds: 1.4,
    text: 'Massive close-range jagged lightning bolt strike crack followed immediately by a booming deep sub-bass thunderclap, epic storm god attack SFX, no music',
  },
  {
    filename: 'thor_shield_summon.mp3',
    duration_seconds: 0.9,
    text: 'Instant surging high-voltage electric force field barrier slamming into place with crackling plasma fence hum, boss shield deployment SFX, no music',
  },
  {
    filename: 'thor_shield_shatter.mp3',
    duration_seconds: 0.8,
    text: 'Electric energy orb shattering violently with a bright crackling electrical overload discharge and metallic pop, game boss weakpoint break SFX, no music',
  },
  {
    filename: 'thor_lightning_grab.mp3',
    duration_seconds: 0.6,
    text: 'Crackling raw lightning arc grabbed and condensed sharply in a fist, tight high-voltage plasma snap and rising electric sizzle, game SFX, no music',
  },
  {
    filename: 'thor_lightning_throw.mp3',
    duration_seconds: 0.8,
    text: 'Supersonic lightning javelin spear hurled fast through the air, razor-sharp electric crack and high-speed plasma whip whoosh, action game SFX, no music',
  },
  {
    filename: 'thor_bifrost_charge.mp3',
    duration_seconds: 0.9,
    text: 'Powerful cosmic energy storm beam charging up, deep rising plasma resonance and swirling hurricane wind buildup, epic boss telegraph SFX, no music, no chimes',
  },
  {
    filename: 'thor_bifrost_fire.mp3',
    duration_seconds: 1.2,
    text: 'Colossal roaring thunder-plasma energy laser beam blast firing horizontally with ferocious crackling lightning discharge, epic arcade boss beam SFX, no music',
  },
  {
    filename: 'thor_phase2_awakening.mp3',
    duration_seconds: 2.2,
    text: 'Cataclysmic thunder god storm awakening, gigantic sky lightning strike impact erupting into a massive booming thunder shockwave and fierce hurricane wind burst, boss phase 2 transition SFX, no music, no voices',
  },
  {
    filename: 'thor_phase2_laugh.mp3',
    duration_seconds: 2.3,
    text: 'Deep booming greedy Viking god laugh, triumphant thunderous villainous hearty chuckle ha ha ha echoing powerfully like a mighty Norse warrior boss entering phase two, deep gravelly bass male voice, no music',
  },
  {
    filename: 'thor_glass_hit.mp3',
    duration_seconds: 0.5,
    text: 'Sharp crisp cracking glass impact with bright crystalline glass shards breaking and a tiny electric spark, bullet striking a magical glass barrier, clean punchy game SFX, no music',
  },
  {
    filename: 'thor_glass_shatter.mp3',
    duration_seconds: 0.85,
    text: 'Dramatic heavy shattering glass explosion with sparkling broken crystal shards scattering loudly and a crisp electric pop, energy shield breaking completely, game SFX, no music',
  },
  {
    filename: 'thor_snowy_wind.mp3',
    duration_seconds: 14.0,
    text: 'Howling icy snowy Nordic mountain wind ambience, rushing freezing alpine blizzard wind and crisp blowing snow gusts across frozen cliffs, seamless atmospheric game background loop, no thunder, no music, no voices',
  },
  {
    filename: 'thor_phase2_storm.mp3',
    duration_seconds: 14.0,
    text: 'Fierce howling snowy blizzard storm ambience filled with hard cracking lightning strikes and heavy booming rolling thunderclaps, intense mountain thunderstorm boss battle background loop, no music, no voices',
  },
  {
    filename: 'thor_hard_thunder.mp3',
    duration_seconds: 1.5,
    text: 'Extremely hard loud close-range lightning bolt strike slamming directly onto a metal warhammer, razor-sharp electric crack followed immediately by a massive earth-shaking sub-bass thunderclap boom, epic game SFX, no music',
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
        prompt_influence: 0.48,
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(
        `ElevenLabs API error for ${spec.filename}: HTTP ${res.status} ${errText.slice(0, 300)}`
      );
    }

    const arrayBuf = await res.arrayBuffer();
    const buf = Buffer.from(arrayBuf);
    fs.writeFileSync(outPath, buf);
    console.log(`OK   ${spec.filename} (${buf.length.toLocaleString()} bytes)`);
  }

  console.log('Done! Thor SFX ready in public/sfx/thor/');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
