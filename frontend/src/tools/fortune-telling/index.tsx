import { useEffect, useMemo, useState } from 'react';
import {
  Bot,
  Calendar,
  Check,
  Compass,
  Copy,
  Grid2x2,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { api, useTaskRunner } from '../../core/api';
import type { TaskRecord, ToolDefinition } from '../../core/types';
import {
  computeAlmanac,
  computeFortune,
  type BirthInput,
  type Gender,
} from './engine';
import { meta } from './meta';
import './fortune.css';

type ActiveTab = 'bazi' | 'ziwei' | 'almanac' | 'ai';

interface OllamaModelsResponse {
  available: boolean;
  base_url: string;
  models: string[];
  error: string | null;
}

interface AiInterpretResult {
  model: string;
  answer: string;
}

// Traditional 4x4 grid positions for iztro palace index 0..11 (寅..丑)
const PALACE_GRID_POS: Record<number, { gridColumn: number; gridRow: number }> = {
  3: { gridColumn: 1, gridRow: 1 }, // 巳
  4: { gridColumn: 2, gridRow: 1 }, // 午
  5: { gridColumn: 3, gridRow: 1 }, // 未
  6: { gridColumn: 4, gridRow: 1 }, // 申
  2: { gridColumn: 1, gridRow: 2 }, // 辰
  7: { gridColumn: 4, gridRow: 2 }, // 酉
  1: { gridColumn: 1, gridRow: 3 }, // 卯
  8: { gridColumn: 4, gridRow: 3 }, // 戌
  0: { gridColumn: 1, gridRow: 4 }, // 寅
  11: { gridColumn: 2, gridRow: 4 }, // 丑
  10: { gridColumn: 3, gridRow: 4 }, // 子
  9: { gridColumn: 4, gridRow: 4 }, // 亥
};

const CHAR_ELEMENT_MAP: Record<string, string> = {
  甲: '木', 乙: '木', 寅: '木', 卯: '木',
  丙: '火', 丁: '火', 巳: '火', 午: '火',
  戊: '土', 己: '土', 辰: '土', 戌: '土', 丑: '土', 未: '土',
  庚: '金', 辛: '金', 申: '金', 酉: '金',
  壬: '水', 癸: '水', 亥: '水', 子: '水',
};

function todayString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function FortuneTellingTool() {
  const nowYear = new Date().getFullYear();
  const [birthDate, setBirthDate] = useState('1998-06-15');
  const [birthTime, setBirthTime] = useState('10:30');
  const [gender, setGender] = useState<Gender>('男');
  const [targetYear, setTargetYear] = useState(nowYear);
  const [tab, setTab] = useState<ActiveTab>('bazi');

  const [almanacDate, setAlmanacDate] = useState(() => todayString());
  const [question, setQuestion] = useState('请综合分析整体命盘特点、性格优势、事业与今年需要注意的方向。');
  const [copied, setCopied] = useState(false);

  const [ollamaInfo, setOllamaInfo] = useState<OllamaModelsResponse | null>(null);
  const [selectedModel, setSelectedModel] = useState('');
  const [checkingOllama, setCheckingOllama] = useState(false);
  const taskRunner = useTaskRunner();

  const { bundle, calcError } = useMemo(() => {
    try {
      const [hStr, mStr] = birthTime.split(':');
      const input: BirthInput = {
        date: birthDate,
        hour: Number(hStr) || 0,
        minute: Number(mStr) || 0,
        gender,
        targetYear,
      };
      return { bundle: computeFortune(input), calcError: null as string | null };
    } catch (err) {
      return {
        bundle: null,
        calcError: err instanceof Error ? err.message : '排盘计算失败，请检查日期输入',
      };
    }
  }, [birthDate, birthTime, gender, targetYear]);

  const almanac = useMemo(() => {
    try {
      return computeAlmanac(almanacDate);
    } catch {
      return null;
    }
  }, [almanacDate]);

  const checkOllama = async () => {
    setCheckingOllama(true);
    try {
      const info = await api.getTool<OllamaModelsResponse>(meta.id, 'ollama-models');
      setOllamaInfo(info);
      if (info.models.length > 0 && !selectedModel) {
        setSelectedModel(info.models[0]);
      }
    } catch (err) {
      setOllamaInfo({
        available: false,
        base_url: 'http://127.0.0.1:11434',
        models: [],
        error: err instanceof Error ? err.message : '本地 Python 后端未运行（不影响纯离线排盘和复制提示词）',
      });
    } finally {
      setCheckingOllama(false);
    }
  };

  useEffect(() => {
    if (tab === 'ai' && ollamaInfo === null) {
      void checkOllama();
    }
  }, [tab]);

  const handleCopyPrompt = async () => {
    if (!bundle) return;
    const fullText = `${bundle.promptMarkdown}\n\n## 我的问题\n${question.trim()}\n\n请基于以上精确排盘事实数据进行客观、通俗、有条理的解读，不要自行修改干支与星曜。`;
    await navigator.clipboard.writeText(fullText);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleRunOllama = () => {
    if (!bundle || !selectedModel.trim()) return;
    void taskRunner.start(() =>
      api.postTool<TaskRecord>(meta.id, 'ai-interpret', {
        chart_markdown: bundle.promptMarkdown,
        question,
        model: selectedModel.trim(),
      })
    );
  };

  const aiResult = taskRunner.task?.result as AiInterpretResult | null | undefined;

  return (
    <div className="page-stack">
      <section className="panel form-stack">
        <div className="ft-controls">
          <label className="field">
            <span className="field-label">公历出生日期</span>
            <input
              type="date"
              className="input"
              value={birthDate}
              onChange={(e) => setBirthDate(e.target.value)}
            />
          </label>

          <label className="field">
            <span className="field-label">出生时间</span>
            <input
              type="time"
              className="input"
              value={birthTime}
              onChange={(e) => setBirthTime(e.target.value)}
            />
          </label>

          <div className="field">
            <span className="field-label">性别</span>
            <div className="ft-gender-group">
              {(['男', '女'] as Gender[]).map((g) => (
                <button
                  key={g}
                  type="button"
                  className={`ft-gender-btn ${gender === g ? 'active' : ''}`}
                  onClick={() => setGender(g)}
                >
                  {g}
                </button>
              ))}
            </div>
          </div>

          <label className="field">
            <span className="field-label">流年年份</span>
            <input
              type="number"
              className="input"
              min={1900}
              max={2100}
              value={targetYear}
              onChange={(e) => setTargetYear(Number(e.target.value) || nowYear)}
            />
          </label>
        </div>

        <div className="ft-tabs">
          <button
            type="button"
            className={`ft-tab ${tab === 'bazi' ? 'active' : ''}`}
            onClick={() => setTab('bazi')}
          >
            <Sparkles size={15} /> 四柱八字
          </button>
          <button
            type="button"
            className={`ft-tab ${tab === 'ziwei' ? 'active' : ''}`}
            onClick={() => setTab('ziwei')}
          >
            <Grid2x2 size={15} /> 紫微十二宫
          </button>
          <button
            type="button"
            className={`ft-tab ${tab === 'almanac' ? 'active' : ''}`}
            onClick={() => setTab('almanac')}
          >
            <Calendar size={15} /> 老黄历
          </button>
          <button
            type="button"
            className={`ft-tab ${tab === 'ai' ? 'active' : ''}`}
            onClick={() => setTab('ai')}
          >
            <Bot size={15} /> AI 辅助解盘
          </button>
        </div>
      </section>

      {calcError && <div className="alert alert-error">{calcError}</div>}

      {bundle && tab === 'bazi' && (
        <>
          <section className="panel form-stack">
            <div className="panel-row-between">
              <h2 className="panel-title">四柱排盘（lunar-javascript 离线精算）</h2>
              <span className="muted-text">
                农历：{bundle.ziwei.lunarDate} · {bundle.ziwei.time}（{bundle.ziwei.timeRange}）· 生肖 {bundle.ziwei.zodiac}
              </span>
            </div>

            <div className="ft-pillar-grid">
              {bundle.bazi.pillars.map((p) => (
                <div
                  key={p.label}
                  className={`ft-pillar-card ${p.label === '日柱' ? 'day-master' : ''}`}
                >
                  <span className="ft-pillar-label">{p.label}</span>
                  <span className="ft-ten-god">{p.stemTenGod}</span>
                  <div className="ft-ganzhi-big">
                    <span className={`el-${CHAR_ELEMENT_MAP[p.stem] ?? ''}`}>{p.stem}</span>
                    <span className={`el-${CHAR_ELEMENT_MAP[p.branch] ?? ''}`}>{p.branch}</span>
                  </div>
                  <div className="ft-pillar-meta">
                    <span>藏干：{p.hiddenStems.join(' ')}</span>
                    <span>副星：{p.branchTenGods.join(' ')}</span>
                    <span>纳音：{p.naYin}</span>
                    <span>五行：{p.wuXing}</span>
                  </div>
                </div>
              ))}
            </div>

            <div className="stat-row">
              <div className="stat-chip">
                <span className="kv-label">日主</span>
                <strong>
                  {bundle.bazi.dayMaster}（{bundle.bazi.dayMasterElement}）
                </strong>
              </div>
              <div className="stat-chip">
                <span className="kv-label">命宫</span>
                <strong>{bundle.bazi.mingGong}</strong>
              </div>
              <div className="stat-chip">
                <span className="kv-label">身宫</span>
                <strong>{bundle.bazi.shenGong}</strong>
              </div>
              <div className="stat-chip">
                <span className="kv-label">胎元</span>
                <strong>{bundle.bazi.taiYuan}</strong>
              </div>
              <div className="stat-chip grow">
                <span className="kv-label">五行缺旺</span>
                <strong>
                  {bundle.bazi.missingElements.length > 0
                    ? `缺：${bundle.bazi.missingElements.join('、')}`
                    : '五行俱全'}
                </strong>
              </div>
            </div>
          </section>

          <section className="panel form-stack">
            <h2 className="panel-title">五行分布（四柱八字统计）</h2>
            <div className="ft-wuxing-grid">
              {(['木', '火', '土', '金', '水'] as const).map((el) => {
                const count = bundle.bazi.wuXingCounts[el];
                const pct = Math.min(100, Math.round((count / 8) * 100));
                return (
                  <div key={el} className={`ft-wuxing-item el-${el}`}>
                    <div className="ft-wuxing-head">
                      <span>{el}</span>
                      <span>{count}</span>
                    </div>
                    <div className="ft-wuxing-bar">
                      <div className="ft-wuxing-fill" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="panel form-stack">
            <div className="panel-row-between">
              <h2 className="panel-title">大运走势</h2>
              <span className="muted-text">
                {bundle.bazi.startAgeDesc}（{bundle.bazi.startSolarDate}）
              </span>
            </div>
            <div className="ft-dayun-grid">
              {bundle.bazi.daYun.map((step) => {
                const isCurrent = targetYear >= step.startYear && targetYear <= step.endYear;
                return (
                  <div key={step.startYear} className={`ft-dayun-item ${isCurrent ? 'current' : ''}`}>
                    <span className="ft-dayun-sub">{step.startAge} 岁起</span>
                    <span className="ft-dayun-gz">{step.ganZhi}</span>
                    <span className="ft-dayun-sub">
                      {step.startYear}-{step.endYear}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>
        </>
      )}

      {bundle && tab === 'ziwei' && (
        <section className="panel form-stack">
          <div className="panel-row-between">
            <h2 className="panel-title">
              <Compass size={16} /> 紫微斗数十二宫（iztro 离线排盘）
            </h2>
            <span className="muted-text">
              高亮蓝框 = 命宫 · 琥珀框 = 身宫 · 四化标签：禄/权/科/忌
            </span>
          </div>

          <div className="ft-ziwei-board">
            {bundle.ziwei.palaces.map((p) => {
              const pos = PALACE_GRID_POS[p.index];
              const cls = [
                'ft-palace',
                p.isSoulPalace ? 'soul' : '',
                p.isBodyPalace ? 'body' : '',
              ]
                .filter(Boolean)
                .join(' ');
              return (
                <div key={p.index} className={cls} style={pos}>
                  <div className="ft-palace-stars">
                    <div className="ft-major-row">
                      {p.majorStars.length > 0 ? (
                        p.majorStars.map((s) => (
                          <span key={s.name} className="ft-star-major">
                            {s.name}
                            {s.brightness && <span className="ft-star-bright">{s.brightness}</span>}
                            {s.mutagen && (
                              <span className={`ft-mutagen ft-mutagen-${s.mutagen}`}>
                                {s.mutagen}
                              </span>
                            )}
                          </span>
                        ))
                      ) : (
                        <span className="ft-star-bright">（无主星）</span>
                      )}
                    </div>
                    {p.minorStars.length > 0 && (
                      <div className="ft-minor-row">
                        {p.minorStars.map((s) => (
                          <span key={s.name}>
                            {s.name}
                            {s.mutagen ? `[${s.mutagen}]` : ''}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="ft-palace-footer">
                    <span className="ft-palace-name">
                      {p.name}
                      {p.isBodyPalace && <span className="ft-palace-tag">身</span>}
                    </span>
                    <span className="ft-palace-stem">
                      {p.decadalRange[0]}-{p.decadalRange[1]} · {p.heavenlyStem}
                      {p.earthlyBranch}
                    </span>
                  </div>
                </div>
              );
            })}

            <div className="ft-ziwei-center">
              <h3 className="ft-center-title">
                {bundle.ziwei.fiveElementsClass} · {bundle.input.gender}命
              </h3>
              <div className="ft-center-meta">
                <div>
                  <span>公历：</span>
                  <strong>{bundle.ziwei.solarDate}</strong>
                </div>
                <div>
                  <span>时辰：</span>
                  <strong>
                    {bundle.ziwei.time}（{bundle.ziwei.timeRange}）
                  </strong>
                </div>
                <div>
                  <span>农历：</span>
                  <strong>{bundle.ziwei.lunarDate}</strong>
                </div>
                <div>
                  <span>生肖/星座：</span>
                  <strong>
                    {bundle.ziwei.zodiac} · {bundle.ziwei.sign}
                  </strong>
                </div>
                <div>
                  <span>命主 / 身主：</span>
                  <strong>
                    {bundle.ziwei.soulStar} / {bundle.ziwei.bodyStar}
                  </strong>
                </div>
                <div>
                  <span>干支四柱：</span>
                  <strong>{bundle.ziwei.chineseDate}</strong>
                </div>
              </div>
              <div className="mini-pre">
                <div>
                  <strong>{bundle.ziwei.horoscope.targetYear} 流年（{bundle.ziwei.horoscope.yearlyStemBranch}）：</strong>
                  {bundle.ziwei.horoscope.yearlyMutagen.join(' · ')}
                </div>
                <div>
                  <strong>当前大限（{bundle.ziwei.horoscope.decadalStemBranch}）：</strong>
                  {bundle.ziwei.horoscope.decadalMutagen.join(' · ')}
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {tab === 'almanac' && (
        <section className="panel form-stack">
          <div className="panel-row-between">
            <h2 className="panel-title">
              <Calendar size={16} /> 离线老黄历与吉神方位
            </h2>
            <div className="input-with-btn">
              <input
                type="date"
                className="input"
                value={almanacDate}
                onChange={(e) => setAlmanacDate(e.target.value)}
              />
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setAlmanacDate(todayString())}
              >
                今天
              </button>
            </div>
          </div>

          {almanac && (
            <>
              <div className="stat-row">
                <div className="stat-chip grow">
                  <span className="kv-label">
                    {almanac.solarDate} · {almanac.weekDay} · {almanac.constellation}
                  </span>
                  <strong>
                    农历 {almanac.lunarDate}（{almanac.ganZhiYear}年 {almanac.ganZhiMonth}月 {almanac.ganZhiDay}日）
                  </strong>
                </div>
                <div className="stat-chip">
                  <span className="kv-label">建除十二值星</span>
                  <strong>{almanac.zhiXing}日</strong>
                </div>
                <div className="stat-chip">
                  <span className="kv-label">冲煞</span>
                  <strong>
                    冲{almanac.chongDesc} 煞{almanac.sha}
                  </strong>
                </div>
              </div>

              <div className="field">
                <span className="field-label">当日宜</span>
                <div className="ft-tag-list">
                  {almanac.yi.map((item) => (
                    <span key={item} className="ft-tag-yi">
                      {item}
                    </span>
                  ))}
                </div>
              </div>

              <div className="field">
                <span className="field-label">当日忌</span>
                <div className="ft-tag-list">
                  {almanac.ji.map((item) => (
                    <span key={item} className="ft-tag-ji">
                      {item}
                    </span>
                  ))}
                </div>
              </div>

              <div className="kv-grid">
                <div className="kv-item">
                  <span className="kv-label">喜神 / 福神 / 财神方位</span>
                  <strong>
                    喜神{almanac.xiPos} · 福神{almanac.fuPos} · 财神{almanac.caiPos}
                  </strong>
                </div>
                <div className="kv-item">
                  <span className="kv-label">胎神方位</span>
                  <strong>{almanac.taiPos}</strong>
                </div>
                <div className="kv-item">
                  <span className="kv-label">节气信息</span>
                  <strong>
                    当日：{almanac.jieQi}（前：{almanac.prevJieQi} / 后：{almanac.nextJieQi}）
                  </strong>
                </div>
                <div className="kv-item">
                  <span className="kv-label">彭祖百忌</span>
                  <strong>
                    {almanac.pengZuGan}；{almanac.pengZuZhi}
                  </strong>
                </div>
              </div>
            </>
          )}
        </section>
      )}

      {bundle && tab === 'ai' && (
        <div className="page-stack">
          <section className="panel form-stack">
            <div className="panel-row-between">
              <h2 className="panel-title">方式一：一键复制精确排盘发给任意 AI</h2>
              <button type="button" className="btn btn-primary" onClick={handleCopyPrompt}>
                {copied ? <Check size={14} /> : <Copy size={14} />}
                {copied ? '已复制完整提示词' : '复制排盘 + 问题提示词'}
              </button>
            </div>
            <label className="field">
              <span className="field-label">你想让 AI 重点分析的问题</span>
              <textarea
                className="ft-textarea"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
              />
            </label>
            <details>
              <summary className="muted-text" style={{ cursor: 'pointer' }}>
                预览结构化排盘事实数据（Markdown）
              </summary>
              <pre className="mini-pre" style={{ marginTop: 8 }}>
                {bundle.promptMarkdown}
              </pre>
            </details>
          </section>

          <section className="panel form-stack">
            <div className="panel-row-between">
              <h2 className="panel-title">方式二：调用本机 Ollama 纯离线解盘（可选）</h2>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={checkingOllama}
                onClick={checkOllama}
              >
                <RefreshCw size={14} /> {checkingOllama ? '检测中…' : '刷新本地模型'}
              </button>
            </div>

            {ollamaInfo && !ollamaInfo.available && (
              <div className="alert alert-warn">
                {ollamaInfo.error}。可在左侧「设置」修改 Ollama 地址，或直接使用上方「一键复制」交给任意 AI。
              </div>
            )}

            <div className="input-with-btn">
              {ollamaInfo && ollamaInfo.models.length > 0 ? (
                <select
                  className="input"
                  value={selectedModel}
                  onChange={(e) => setSelectedModel(e.target.value)}
                >
                  {ollamaInfo.models.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  className="input"
                  placeholder="输入本地 Ollama 模型名（如 qwen2.5:7b）"
                  value={selectedModel}
                  onChange={(e) => setSelectedModel(e.target.value)}
                />
              )}
              <button
                type="button"
                className="btn btn-primary"
                disabled={taskRunner.isRunning || !selectedModel.trim()}
                onClick={handleRunOllama}
              >
                <Bot size={14} /> {taskRunner.isRunning ? '本地模型解读中…' : '开始离线解盘'}
              </button>
            </div>

            {taskRunner.error && <div className="alert alert-error">{taskRunner.error}</div>}
            {taskRunner.task && taskRunner.task.status !== 'completed' && (
              <div className="task-box">
                <div className="task-header">
                  <span>{taskRunner.task.message || taskRunner.task.status}</span>
                  <strong>{taskRunner.task.progress}%</strong>
                </div>
                <div className="progress-track">
                  <div
                    className="progress-fill"
                    style={{ width: `${taskRunner.task.progress}%` }}
                  />
                </div>
              </div>
            )}
            {taskRunner.task?.status === 'failed' && taskRunner.task.error && (
              <div className="alert alert-error">{taskRunner.task.error}</div>
            )}
            {aiResult?.answer && (
              <div className="ft-ai-answer">
                <div className="kv-label" style={{ marginBottom: 8 }}>
                  模型：{aiResult.model}
                </div>
                {aiResult.answer}
              </div>
            )}
          </section>
        </div>
      )}

      <p className="ft-disclaimer">
        排盘数据由开源历法库 iztro &amp; lunar-javascript 本地离线计算生成，传统术数内容仅供文化研究与个人娱乐参考。
      </p>
    </div>
  );
}

const tool: ToolDefinition = {
  meta,
  component: FortuneTellingTool,
};

export default tool;
