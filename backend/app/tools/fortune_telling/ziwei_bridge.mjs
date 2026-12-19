import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const requireLocal = createRequire(import.meta.url);

let astro;
try {
  ({ astro } = requireLocal('iztro'));
} catch (err) {
  process.stderr.write(
    `Missing Node dependency 'iztro' in ${__dirname}. Run \`npm install\` in backend/app/tools/fortune_telling.\n`
  );
  process.exit(1);
}

const MUTAGEN_LABELS = ['化禄', '化权', '化科', '化忌'];

function hourToTimeIndex(hour) {
  if (hour === 0) return 0;
  if (hour >= 23) return 12;
  return Math.floor((hour + 1) / 2);
}

let raw = '';
for await (const chunk of process.stdin) {
  raw += chunk;
}

const input = JSON.parse(raw || '{}');
const date = String(input.date || '');
const hour = Number(input.hour ?? 12);
const gender = input.gender === '女' ? '女' : '男';
const targetYear = Number(input.target_year ?? new Date().getFullYear());

const timeIndex = hourToTimeIndex(hour);
const astrolabe = astro.bySolar(date, timeIndex, gender, true, 'zh-CN');
const horoscope = astrolabe.horoscope(new Date(targetYear, 5, 15));

const formatMutagens = (stars) =>
  stars.map((star, idx) => `${star}${MUTAGEN_LABELS[idx] ?? ''}`);

const result = {
  solar_date: astrolabe.solarDate,
  lunar_date: astrolabe.lunarDate,
  chinese_date: astrolabe.chineseDate,
  time: astrolabe.time,
  time_range: astrolabe.timeRange,
  gender,
  zodiac: astrolabe.zodiac,
  sign: astrolabe.sign,
  five_elements_class: astrolabe.fiveElementsClass,
  soul_star: astrolabe.soul,
  body_star: astrolabe.body,
  soul_branch: astrolabe.earthlyBranchOfSoulPalace,
  body_branch: astrolabe.earthlyBranchOfBodyPalace,
  horoscope: {
    target_year: targetYear,
    decadal_stem_branch: `${horoscope.decadal.heavenlyStem}${horoscope.decadal.earthlyBranch}`,
    decadal_mutagen: formatMutagens(horoscope.decadal.mutagen),
    yearly_stem_branch: `${horoscope.yearly.heavenlyStem}${horoscope.yearly.earthlyBranch}`,
    yearly_mutagen: formatMutagens(horoscope.yearly.mutagen),
  },
  palaces: astrolabe.palaces.map((p) => ({
    name: p.name,
    stem_branch: `${p.heavenlyStem}${p.earthlyBranch}`,
    is_soul_palace: p.earthlyBranch === astrolabe.earthlyBranchOfSoulPalace,
    is_body_palace: p.isBodyPalace,
    decadal_range: p.decadal.range,
    major_stars: p.majorStars.map((s) => ({
      name: s.name,
      brightness: s.brightness ?? '',
      mutagen: s.mutagen ?? '',
    })),
    minor_stars: p.minorStars.map((s) => ({
      name: s.name,
      mutagen: s.mutagen ?? '',
    })),
  })),
};

process.stdout.write(JSON.stringify(result));
