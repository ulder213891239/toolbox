import { astro } from 'iztro';
import { Solar } from 'lunar-javascript';

export type Gender = '男' | '女';

export interface BirthInput {
  /** YYYY-MM-DD (solar / Gregorian date) */
  date: string;
  /** 0..23 */
  hour: number;
  /** 0..59 */
  minute: number;
  gender: Gender;
  /** Target year for horoscope decadal/yearly lookup */
  targetYear: number;
}

export interface BaziPillar {
  label: string;
  ganZhi: string;
  stem: string;
  branch: string;
  stemTenGod: string;
  branchTenGods: string[];
  hiddenStems: string[];
  naYin: string;
  wuXing: string;
}

export interface DaYunStep {
  startYear: number;
  endYear: number;
  startAge: number;
  ganZhi: string;
}

export interface BaziResult {
  pillars: BaziPillar[];
  dayMaster: string;
  dayMasterElement: string;
  wuXingCounts: Record<'木' | '火' | '土' | '金' | '水', number>;
  missingElements: string[];
  mingGong: string;
  shenGong: string;
  taiYuan: string;
  startAgeDesc: string;
  startSolarDate: string;
  daYun: DaYunStep[];
}

export interface ZiweiStarItem {
  name: string;
  brightness: string;
  mutagen: string;
}

export interface ZiweiPalaceItem {
  index: number;
  name: string;
  heavenlyStem: string;
  earthlyBranch: string;
  isBodyPalace: boolean;
  isSoulPalace: boolean;
  majorStars: ZiweiStarItem[];
  minorStars: ZiweiStarItem[];
  adjectiveStars: string[];
  changsheng12: string;
  decadalRange: [number, number];
}

export interface ZiweiResult {
  solarDate: string;
  lunarDate: string;
  chineseDate: string;
  time: string;
  timeRange: string;
  zodiac: string;
  sign: string;
  fiveElementsClass: string;
  soulStar: string;
  bodyStar: string;
  soulBranch: string;
  bodyBranch: string;
  palaces: ZiweiPalaceItem[];
  horoscope: {
    targetYear: number;
    decadalStemBranch: string;
    decadalMutagen: string[];
    yearlyStemBranch: string;
    yearlyMutagen: string[];
  };
}

export interface AlmanacResult {
  solarDate: string;
  weekDay: string;
  lunarDate: string;
  ganZhiYear: string;
  ganZhiMonth: string;
  ganZhiDay: string;
  zodiac: string;
  constellation: string;
  zhiXing: string;
  jieQi: string;
  prevJieQi: string;
  nextJieQi: string;
  yi: string[];
  ji: string[];
  chongDesc: string;
  sha: string;
  xiPos: string;
  fuPos: string;
  caiPos: string;
  taiPos: string;
  pengZuGan: string;
  pengZuZhi: string;
}

export interface FortuneBundle {
  input: BirthInput;
  bazi: BaziResult;
  ziwei: ZiweiResult;
  promptMarkdown: string;
}

const STEM_ELEMENT_MAP: Record<string, string> = {
  甲: '木',
  乙: '木',
  丙: '火',
  丁: '火',
  戊: '土',
  己: '土',
  庚: '金',
  辛: '金',
  壬: '水',
  癸: '水',
};

const MUTAGEN_LABELS = ['化禄', '化权', '化科', '化忌'];

export function hourToIztroTimeIndex(hour: number): number {
  if (hour === 0) return 0; // 早子时 00:00~01:00
  if (hour >= 23) return 12; // 晚子时 23:00~00:00
  return Math.floor((hour + 1) / 2);
}

function parseYmd(dateStr: string): [number, number, number] {
  const [y, m, d] = dateStr.split('-').map((part) => Number(part));
  if (!y || !m || !d) {
    throw new Error(`无效日期格式: ${dateStr}`);
  }
  return [y, m, d];
}

export function computeAlmanac(dateStr: string): AlmanacResult {
  const [year, month, day] = parseYmd(dateStr);
  const solar = Solar.fromYmd(year, month, day);
  const lunar = solar.getLunar();

  const weekMap = ['日', '一', '二', '三', '四', '五', '六'];
  const weekDay = `星期${weekMap[solar.getWeek()] ?? ''}`;

  return {
    solarDate: solar.toYmd(),
    weekDay,
    lunarDate: `${lunar.getYearInChinese()}年${lunar.getMonthInChinese()}月${lunar.getDayInChinese()}`,
    ganZhiYear: lunar.getYearInGanZhi(),
    ganZhiMonth: lunar.getMonthInGanZhi(),
    ganZhiDay: lunar.getDayInGanZhi(),
    zodiac: lunar.getYearShengXiao(),
    constellation: `${solar.getXingZuo()}座`,
    zhiXing: lunar.getZhiXing(),
    jieQi: lunar.getJieQi() || '无（非节气当日）',
    prevJieQi: lunar.getPrevJieQi(true).getName(),
    nextJieQi: lunar.getNextJieQi(true).getName(),
    yi: lunar.getDayYi(),
    ji: lunar.getDayJi(),
    chongDesc: lunar.getDayChongDesc(),
    sha: lunar.getDaySha(),
    xiPos: lunar.getDayPositionXiDesc(),
    fuPos: lunar.getDayPositionFuDesc(),
    caiPos: lunar.getDayPositionCaiDesc(),
    taiPos: lunar.getDayPositionTai(),
    pengZuGan: lunar.getPengZuGan(),
    pengZuZhi: lunar.getPengZuZhi(),
  };
}

export function computeFortune(input: BirthInput): FortuneBundle {
  const [year, month, day] = parseYmd(input.date);
  const solar = Solar.fromYmdHms(year, month, day, input.hour, input.minute, 0);
  const lunar = solar.getLunar();
  const ec = lunar.getEightChar();
  const yun = ec.getYun(input.gender === '男' ? 1 : 0);

  const pillars: BaziPillar[] = [
    {
      label: '年柱',
      ganZhi: ec.getYear(),
      stem: ec.getYearGan(),
      branch: ec.getYearZhi(),
      stemTenGod: ec.getYearShiShenGan(),
      branchTenGods: ec.getYearShiShenZhi(),
      hiddenStems: ec.getYearHideGan(),
      naYin: ec.getYearNaYin(),
      wuXing: ec.getYearWuXing(),
    },
    {
      label: '月柱',
      ganZhi: ec.getMonth(),
      stem: ec.getMonthGan(),
      branch: ec.getMonthZhi(),
      stemTenGod: ec.getMonthShiShenGan(),
      branchTenGods: ec.getMonthShiShenZhi(),
      hiddenStems: ec.getMonthHideGan(),
      naYin: ec.getMonthNaYin(),
      wuXing: ec.getMonthWuXing(),
    },
    {
      label: '日柱',
      ganZhi: ec.getDay(),
      stem: ec.getDayGan(),
      branch: ec.getDayZhi(),
      stemTenGod: '日主',
      branchTenGods: ec.getDayShiShenZhi(),
      hiddenStems: ec.getDayHideGan(),
      naYin: ec.getDayNaYin(),
      wuXing: ec.getDayWuXing(),
    },
    {
      label: '时柱',
      ganZhi: ec.getTime(),
      stem: ec.getTimeGan(),
      branch: ec.getTimeZhi(),
      stemTenGod: ec.getTimeShiShenGan(),
      branchTenGods: ec.getTimeShiShenZhi(),
      hiddenStems: ec.getTimeHideGan(),
      naYin: ec.getTimeNaYin(),
      wuXing: ec.getTimeWuXing(),
    },
  ];

  const wuXingCounts: Record<'木' | '火' | '土' | '金' | '水', number> = {
    木: 0,
    火: 0,
    土: 0,
    金: 0,
    水: 0,
  };
  for (const pillar of pillars) {
    for (const ch of pillar.wuXing) {
      if (ch in wuXingCounts) {
        wuXingCounts[ch as keyof typeof wuXingCounts] += 1;
      }
    }
  }
  const missingElements = (Object.keys(wuXingCounts) as Array<keyof typeof wuXingCounts>).filter(
    (k) => wuXingCounts[k] === 0
  );

  const rawDaYun = yun.getDaYun(9);
  const daYun: DaYunStep[] = rawDaYun
    .filter((item) => Boolean(item.getGanZhi()))
    .slice(0, 8)
    .map((item) => ({
      startYear: item.getStartYear(),
      endYear: item.getEndYear(),
      startAge: item.getStartAge(),
      ganZhi: item.getGanZhi(),
    }));

  const dayMaster = ec.getDayGan();
  const bazi: BaziResult = {
    pillars,
    dayMaster,
    dayMasterElement: STEM_ELEMENT_MAP[dayMaster] ?? '',
    wuXingCounts,
    missingElements,
    mingGong: ec.getMingGong(),
    shenGong: ec.getShenGong(),
    taiYuan: ec.getTaiYuan(),
    startAgeDesc: `出生后 ${yun.getStartYear()} 年 ${yun.getStartMonth()} 个月 ${yun.getStartDay()} 天起运`,
    startSolarDate: yun.getStartSolar().toYmd(),
    daYun,
  };

  // Zi Wei Dou Shu via iztro
  const timeIndex = hourToIztroTimeIndex(input.hour);
  const astrolabe = astro.bySolar(input.date, timeIndex, input.gender, true, 'zh-CN');
  const horoscope = astrolabe.horoscope(new Date(input.targetYear, 5, 15));

  const palaces: ZiweiPalaceItem[] = astrolabe.palaces.map((p) => ({
    index: p.index,
    name: p.name,
    heavenlyStem: p.heavenlyStem,
    earthlyBranch: p.earthlyBranch,
    isBodyPalace: p.isBodyPalace,
    isSoulPalace: p.earthlyBranch === astrolabe.earthlyBranchOfSoulPalace,
    majorStars: p.majorStars.map((s) => ({
      name: s.name,
      brightness: s.brightness ?? '',
      mutagen: s.mutagen ?? '',
    })),
    minorStars: p.minorStars.map((s) => ({
      name: s.name,
      brightness: s.brightness ?? '',
      mutagen: s.mutagen ?? '',
    })),
    adjectiveStars: p.adjectiveStars.map((s) => s.name),
    changsheng12: p.changsheng12,
    decadalRange: [p.decadal.range[0], p.decadal.range[1]],
  }));

  const formatMutagens = (stars: string[]) =>
    stars.map((star, idx) => `${star}${MUTAGEN_LABELS[idx] ?? ''}`);

  const ziwei: ZiweiResult = {
    solarDate: astrolabe.solarDate,
    lunarDate: astrolabe.lunarDate,
    chineseDate: astrolabe.chineseDate,
    time: astrolabe.time,
    timeRange: astrolabe.timeRange,
    zodiac: astrolabe.zodiac,
    sign: astrolabe.sign,
    fiveElementsClass: astrolabe.fiveElementsClass,
    soulStar: astrolabe.soul,
    bodyStar: astrolabe.body,
    soulBranch: astrolabe.earthlyBranchOfSoulPalace,
    bodyBranch: astrolabe.earthlyBranchOfBodyPalace,
    palaces,
    horoscope: {
      targetYear: input.targetYear,
      decadalStemBranch: `${horoscope.decadal.heavenlyStem}${horoscope.decadal.earthlyBranch}`,
      decadalMutagen: formatMutagens(horoscope.decadal.mutagen),
      yearlyStemBranch: `${horoscope.yearly.heavenlyStem}${horoscope.yearly.earthlyBranch}`,
      yearlyMutagen: formatMutagens(horoscope.yearly.mutagen),
    },
  };

  const promptMarkdown = buildAiPromptMarkdown(input, bazi, ziwei);

  return { input, bazi, ziwei, promptMarkdown };
}

function buildAiPromptMarkdown(input: BirthInput, bazi: BaziResult, ziwei: ZiweiResult): string {
  const pillarLines = bazi.pillars.map(
    (p) =>
      `- ${p.label}：${p.ganZhi}（天干十神：${p.stemTenGod}；藏干：${p.hiddenStems.join('/')}；纳音：${p.naYin}；五行：${p.wuXing}）`
  );
  const wxSummary = Object.entries(bazi.wuXingCounts)
    .map(([k, v]) => `${k}${v}`)
    .join('、');
  const daYunSummary = bazi.daYun
    .map((d) => `${d.startAge}岁(${d.startYear}) ${d.ganZhi}`)
    .join(' → ');

  const palaceLines = ziwei.palaces.map((p) => {
    const majors = p.majorStars
      .map((s) => `${s.name}${s.brightness ? `[${s.brightness}]` : ''}${s.mutagen ? `(化${s.mutagen})` : ''}`)
      .join('、');
    const minors = p.minorStars
      .map((s) => `${s.name}${s.mutagen ? `(化${s.mutagen})` : ''}`)
      .join('、');
    const tags = [p.isSoulPalace ? '命宫' : '', p.isBodyPalace ? '身宫' : ''].filter(Boolean).join('/');
    return `- ${p.name}宫[${p.heavenlyStem}${p.earthlyBranch}]${tags ? `(${tags})` : ''}（大限 ${p.decadalRange[0]}-${p.decadalRange[1]}）：主星=${majors || '空宫'}；辅星=${minors || '无'}`;
  });

  return [
    '# 个人命盘事实数据（离线确定性排盘）',
    '',
    '## 基本信息',
    `- 性别：${input.gender}`,
    `- 公历：${ziwei.solarDate} ${String(input.hour).padStart(2, '0')}:${String(input.minute).padStart(2, '0')}（${ziwei.time} ${ziwei.timeRange}）`,
    `- 农历：${ziwei.lunarDate}（生肖：${ziwei.zodiac}，星座：${ziwei.sign}）`,
    `- 紫微格局信息：${ziwei.fiveElementsClass}，命主 ${ziwei.soulStar}，身主 ${ziwei.bodyStar}`,
    '',
    '## 四柱八字',
    ...pillarLines,
    `- 日主：${bazi.dayMaster}（${bazi.dayMasterElement}）；五行分布：${wxSummary}${bazi.missingElements.length ? `（缺：${bazi.missingElements.join('、')}）` : '（五行俱全）'}`,
    `- 命宫：${bazi.mingGong}，身宫：${bazi.shenGong}，胎元：${bazi.taiYuan}`,
    `- 起运：${bazi.startAgeDesc}（${bazi.startSolarDate}）`,
    `- 大运：${daYunSummary}`,
    '',
    '## 紫微斗数十二宫',
    ...palaceLines,
    '',
    `## ${ziwei.horoscope.targetYear} 年运限参考`,
    `- 当前大限干支：${ziwei.horoscope.decadalStemBranch}，大限四化：${ziwei.horoscope.decadalMutagen.join('、')}`,
    `- 流年干支：${ziwei.horoscope.yearlyStemBranch}，流年四化：${ziwei.horoscope.yearlyMutagen.join('、')}`,
  ].join('\n');
}
