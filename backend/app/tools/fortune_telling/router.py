from __future__ import annotations

import json
import subprocess
from datetime import date as date_cls
from pathlib import Path
from typing import Literal
import httpx
from fastapi import APIRouter, HTTPException, Request
from lunar_python import Solar
from pydantic import BaseModel, Field

from app.core.tasks import TaskContext, TaskRecord, task_manager

TOOL_ID = "fortune-telling"
router = APIRouter()

STEM_ELEMENT_MAP = {
    "甲": "木", "乙": "木",
    "丙": "火", "丁": "火",
    "戊": "土", "己": "土",
    "庚": "金", "辛": "金",
    "壬": "水", "癸": "水",
}
WEEK_MAP = ["日", "一", "二", "三", "四", "五", "六"]
ZIWEI_BRIDGE_SCRIPT = Path(__file__).resolve().parent / "ziwei_bridge.mjs"


def _parse_ymd(date_str: str) -> tuple[int, int, int]:
    try:
        parsed = date_cls.fromisoformat(date_str)
        return parsed.year, parsed.month, parsed.day
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=f"Invalid date '{date_str}', expected YYYY-MM-DD") from exc


class BaziRequest(BaseModel):
    date: str = Field(..., description="Gregorian birth date in YYYY-MM-DD format, e.g. '1998-06-15'")
    hour: int = Field(default=12, ge=0, le=23, description="Birth hour in 24h format (0-23)")
    minute: int = Field(default=0, ge=0, le=59, description="Birth minute (0-59)")
    gender: Literal["男", "女"] = Field(default="男", description="Gender ('男' or '女') for DaYun calculation")


class ZiweiRequest(BaseModel):
    date: str = Field(..., description="Gregorian birth date in YYYY-MM-DD format, e.g. '1998-06-15'")
    hour: int = Field(default=12, ge=0, le=23, description="Birth hour in 24h format (0-23)")
    gender: Literal["男", "女"] = Field(default="男", description="Gender ('男' or '女')")
    target_year: int = Field(
        default_factory=lambda: date_cls.today().year,
        ge=1900,
        le=2100,
        description="Target year for decadal and yearly horoscope mutagens",
    )


class AlmanacRequest(BaseModel):
    date: str = Field(
        default_factory=lambda: date_cls.today().isoformat(),
        description="Gregorian date in YYYY-MM-DD format (defaults to today)",
    )


class AiInterpretRequest(BaseModel):
    chart_markdown: str = Field(..., min_length=10, max_length=20000)
    question: str = Field(default="请综合分析整体命盘特点、优势与近期需要注意的方向。", max_length=1000)
    model: str = Field(..., min_length=1, max_length=120)


@router.post("/bazi")
def calculate_bazi(payload: BaziRequest) -> dict:
    """Calculate deterministic Chinese Four Pillars (BaZi), Ten Gods, Five Elements, and DaYun."""
    year, month, day = _parse_ymd(payload.date)
    solar = Solar.fromYmdHms(year, month, day, payload.hour, payload.minute, 0)
    lunar = solar.getLunar()
    ec = lunar.getEightChar()
    yun = ec.getYun(1 if payload.gender == "男" else 0)

    pillars = [
        {
            "label": "年柱",
            "gan_zhi": ec.getYear(),
            "stem_ten_god": ec.getYearShiShenGan(),
            "branch_ten_gods": ec.getYearShiShenZhi(),
            "hidden_stems": ec.getYearHideGan(),
            "na_yin": ec.getYearNaYin(),
            "wu_xing": ec.getYearWuXing(),
        },
        {
            "label": "月柱",
            "gan_zhi": ec.getMonth(),
            "stem_ten_god": ec.getMonthShiShenGan(),
            "branch_ten_gods": ec.getMonthShiShenZhi(),
            "hidden_stems": ec.getMonthHideGan(),
            "na_yin": ec.getMonthNaYin(),
            "wu_xing": ec.getMonthWuXing(),
        },
        {
            "label": "日柱",
            "gan_zhi": ec.getDay(),
            "stem_ten_god": "日主",
            "branch_ten_gods": ec.getDayShiShenZhi(),
            "hidden_stems": ec.getDayHideGan(),
            "na_yin": ec.getDayNaYin(),
            "wu_xing": ec.getDayWuXing(),
        },
        {
            "label": "时柱",
            "gan_zhi": ec.getTime(),
            "stem_ten_god": ec.getTimeShiShenGan(),
            "branch_ten_gods": ec.getTimeShiShenZhi(),
            "hidden_stems": ec.getTimeHideGan(),
            "na_yin": ec.getTimeNaYin(),
            "wu_xing": ec.getTimeWuXing(),
        },
    ]

    wuxing_counts = {"木": 0, "火": 0, "土": 0, "金": 0, "水": 0}
    for pillar in pillars:
        for ch in pillar["wu_xing"]:
            if ch in wuxing_counts:
                wuxing_counts[ch] += 1

    day_master = ec.getDayGan()
    dayun = [
        {
            "start_age": step.getStartAge(),
            "start_year": step.getStartYear(),
            "end_year": step.getEndYear(),
            "gan_zhi": step.getGanZhi(),
        }
        for step in yun.getDaYun(9)
        if step.getGanZhi()
    ][:8]

    return {
        "solar_date": f"{payload.date} {payload.hour:02d}:{payload.minute:02d}",
        "lunar_date": f"{lunar.getYearInChinese()}年{lunar.getMonthInChinese()}月{lunar.getDayInChinese()}",
        "gender": payload.gender,
        "zodiac": lunar.getYearShengXiao(),
        "day_master": day_master,
        "day_master_element": STEM_ELEMENT_MAP.get(day_master, ""),
        "pillars": pillars,
        "wuxing_counts": wuxing_counts,
        "missing_elements": [k for k, v in wuxing_counts.items() if v == 0],
        "ming_gong": ec.getMingGong(),
        "shen_gong": ec.getShenGong(),
        "tai_yuan": ec.getTaiYuan(),
        "start_age_desc": f"出生后 {yun.getStartYear()} 年 {yun.getStartMonth()} 个月 {yun.getStartDay()} 天起运",
        "start_solar_date": yun.getStartSolar().toYmd(),
        "da_yun": dayun,
    }


@router.post("/ziwei")
def calculate_ziwei(payload: ZiweiRequest) -> dict:
    """Calculate deterministic Zi Wei Dou Shu 12-palace astrolabe and target-year horoscope via iztro."""
    _parse_ymd(payload.date)
    proc = subprocess.run(
        ["node", str(ZIWEI_BRIDGE_SCRIPT)],
        input=json.dumps(payload.model_dump(), ensure_ascii=False),
        text=True,
        encoding="utf-8",
        capture_output=True,
        timeout=15,
        check=False,
    )
    if proc.returncode != 0:
        raise HTTPException(
            status_code=500,
            detail=f"iztro Node bridge failed: {(proc.stderr or proc.stdout).strip()}",
        )
    return json.loads(proc.stdout)


@router.post("/almanac")
def query_almanac(payload: AlmanacRequest) -> dict:
    """Query offline Chinese Almanac (lunar date, Yi/Ji, auspicious directions, JieQi, PengZu)."""
    year, month, day = _parse_ymd(payload.date)
    solar = Solar.fromYmd(year, month, day)
    lunar = solar.getLunar()
    return {
        "solar_date": solar.toYmd(),
        "week_day": f"星期{WEEK_MAP[solar.getWeek()]}",
        "lunar_date": f"{lunar.getYearInChinese()}年{lunar.getMonthInChinese()}月{lunar.getDayInChinese()}",
        "gan_zhi": {
            "year": lunar.getYearInGanZhi(),
            "month": lunar.getMonthInGanZhi(),
            "day": lunar.getDayInGanZhi(),
        },
        "zodiac": lunar.getYearShengXiao(),
        "constellation": f"{solar.getXingZuo()}座",
        "zhi_xing": lunar.getZhiXing(),
        "jie_qi": lunar.getJieQi() or None,
        "prev_jie_qi": lunar.getPrevJieQi(True).getName(),
        "next_jie_qi": lunar.getNextJieQi(True).getName(),
        "yi": lunar.getDayYi(),
        "ji": lunar.getDayJi(),
        "chong": lunar.getDayChongDesc(),
        "sha": lunar.getDaySha(),
        "directions": {
            "xi": lunar.getDayPositionXiDesc(),
            "fu": lunar.getDayPositionFuDesc(),
            "cai": lunar.getDayPositionCaiDesc(),
            "tai": lunar.getDayPositionTai(),
        },
        "peng_zu": [lunar.getPengZuGan(), lunar.getPengZuZhi()],
    }


@router.get("/ollama-models", tags=["no-mcp"])
def list_ollama_models(request: Request) -> dict:
    """Query locally installed Ollama models using the shared toolbox setting."""
    settings = request.app.state.settings_store.load()
    base_url = settings.ollama_base_url.rstrip("/")
    try:
        with httpx.Client(timeout=3.0) as client:
            resp = client.get(f"{base_url}/api/tags")
            resp.raise_for_status()
            data = resp.json()
            models = [m["name"] for m in data.get("models", []) if isinstance(m, dict) and m.get("name")]
            return {
                "available": True,
                "base_url": base_url,
                "models": models,
                "error": None,
            }
    except Exception as exc:
        return {
            "available": False,
            "base_url": base_url,
            "models": [],
            "error": f"未能连接本地 Ollama ({base_url}): {exc}",
        }


@router.post("/ai-interpret", response_model=TaskRecord, tags=["no-mcp"])
def start_ai_interpret(payload: AiInterpretRequest, request: Request) -> TaskRecord:
    """Run offline AI interpretation via local Ollama in the background task queue."""
    settings = request.app.state.settings_store.load()
    base_url = settings.ollama_base_url.rstrip("/")

    full_prompt = (
        "你是一位精通子平八字与紫微斗数的命理顾问。请严格基于下方由确定性历法算法排出的命盘事实数据进行分析，"
        "不要自行篡改干支、星曜或四化。请用通俗、客观、有条理的中文解读，避免故弄玄虚和绝对化恐吓，结尾附一句理性参考提示。\n\n"
        f"{payload.chart_markdown}\n\n"
        f"## 咨询问题\n{payload.question.strip()}\n"
    )

    def worker(ctx: TaskContext) -> dict:
        ctx.log(f"Connecting to local Ollama at {base_url} with model '{payload.model}'")
        ctx.update(20, f"正在调用本地模型 {payload.model} 生成解盘…")
        with httpx.Client(timeout=180.0) as client:
            resp = client.post(
                f"{base_url}/api/generate",
                json={
                    "model": payload.model,
                    "prompt": full_prompt,
                    "stream": False,
                },
            )
            resp.raise_for_status()
            data = resp.json()
        answer = str(data.get("response", "")).strip()
        if not answer:
            raise RuntimeError("Ollama returned an empty response")
        ctx.log(f"Received {len(answer)} characters from {payload.model}")
        ctx.update(100, "解盘完成")
        return {
            "model": payload.model,
            "answer": answer,
        }

    return task_manager.submit(
        tool_id=TOOL_ID,
        name=f"Ollama 解盘 ({payload.model})",
        fn=worker,
    )
