declare module 'lunar-javascript' {
  export interface JieQi {
    getName(): string;
  }

  export interface DaYun {
    getStartYear(): number;
    getEndYear(): number;
    getStartAge(): number;
    getGanZhi(): string;
  }

  export interface Yun {
    getStartYear(): number;
    getStartMonth(): number;
    getStartDay(): number;
    getStartSolar(): Solar;
    getDaYun(n?: number): DaYun[];
  }

  export interface EightChar {
    getYear(): string;
    getYearGan(): string;
    getYearZhi(): string;
    getYearShiShenGan(): string;
    getYearShiShenZhi(): string[];
    getYearHideGan(): string[];
    getYearNaYin(): string;
    getYearWuXing(): string;

    getMonth(): string;
    getMonthGan(): string;
    getMonthZhi(): string;
    getMonthShiShenGan(): string;
    getMonthShiShenZhi(): string[];
    getMonthHideGan(): string[];
    getMonthNaYin(): string;
    getMonthWuXing(): string;

    getDay(): string;
    getDayGan(): string;
    getDayZhi(): string;
    getDayShiShenZhi(): string[];
    getDayHideGan(): string[];
    getDayNaYin(): string;
    getDayWuXing(): string;

    getTime(): string;
    getTimeGan(): string;
    getTimeZhi(): string;
    getTimeShiShenGan(): string;
    getTimeShiShenZhi(): string[];
    getTimeHideGan(): string[];
    getTimeNaYin(): string;
    getTimeWuXing(): string;

    getMingGong(): string;
    getShenGong(): string;
    getTaiYuan(): string;
    getYun(gender: number): Yun;
  }

  export interface Lunar {
    getYearInChinese(): string;
    getMonthInChinese(): string;
    getDayInChinese(): string;
    getYearInGanZhi(): string;
    getMonthInGanZhi(): string;
    getDayInGanZhi(): string;
    getYearShengXiao(): string;
    getZhiXing(): string;
    getJieQi(): string;
    getPrevJieQi(wholeDay?: boolean): JieQi;
    getNextJieQi(wholeDay?: boolean): JieQi;
    getDayYi(): string[];
    getDayJi(): string[];
    getDayChongDesc(): string;
    getDaySha(): string;
    getDayPositionXiDesc(): string;
    getDayPositionFuDesc(): string;
    getDayPositionCaiDesc(): string;
    getDayPositionTai(): string;
    getPengZuGan(): string;
    getPengZuZhi(): string;
    getEightChar(): EightChar;
  }

  export class Solar {
    static fromYmd(year: number, month: number, day: number): Solar;
    static fromYmdHms(
      year: number,
      month: number,
      day: number,
      hour: number,
      minute: number,
      second: number
    ): Solar;
    toYmd(): string;
    getWeek(): number;
    getXingZuo(): string;
    getLunar(): Lunar;
  }
}
