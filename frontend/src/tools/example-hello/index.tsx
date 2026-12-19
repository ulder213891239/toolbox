import { useMemo, useState } from 'react';
import { Play, Send, Sparkles } from 'lucide-react';
import { api, useTaskRunner } from '../../core/api';
import type { TaskRecord, ToolDefinition } from '../../core/types';
import { meta } from './meta';

interface EchoResponse {
  original: string;
  reversed: string;
  char_count: number;
  word_count: number;
  python_version: string;
  os: string;
  server_time: string;
}

function ExampleHelloTool() {
  const [text, setText] = useState('Hello Local Toolbox');
  const [echoResult, setEchoResult] = useState<EchoResponse | null>(null);
  const [echoError, setEchoError] = useState<string | null>(null);
  const [echoLoading, setEchoLoading] = useState(false);

  const taskRunner = useTaskRunner();

  // 1) Pure frontend offline computation (zero network latency)
  const localStats = useMemo(() => {
    const bytes = new TextEncoder().encode(text).length;
    return {
      chars: text.length,
      bytes,
      upper: text.toUpperCase(),
    };
  }, [text]);

  // 2) Synchronous Python backend call
  const handleEcho = async () => {
    if (!text.trim()) return;
    setEchoLoading(true);
    setEchoError(null);
    try {
      const data = await api.postTool<EchoResponse>(meta.id, 'echo', { text });
      setEchoResult(data);
    } catch (err) {
      setEchoError(err instanceof Error ? err.message : '请求失败，请检查后端是否已启动');
    } finally {
      setEchoLoading(false);
    }
  };

  // 3) Background long-running task with live progress bar & logs
  const handleStartTask = () => {
    void taskRunner.start(() =>
      api.postTool<TaskRecord>(meta.id, 'demo-task', {
        steps: 4,
        delay_seconds: 0.35,
      })
    );
  };

  return (
    <div className="page-stack">
      <section className="panel form-stack">
        <h2 className="panel-title">
          <Sparkles size={16} /> 1. 纯前端离线计算（零延迟，无需后端）
        </h2>
        <input
          className="input"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="输入任意文本实时计算…"
        />
        <div className="stat-row">
          <div className="stat-chip">
            <span className="kv-label">字符数</span>
            <strong>{localStats.chars}</strong>
          </div>
          <div className="stat-chip">
            <span className="kv-label">UTF-8 字节</span>
            <strong>{localStats.bytes}</strong>
          </div>
          <div className="stat-chip grow">
            <span className="kv-label">大写预览</span>
            <code>{localStats.upper || '—'}</code>
          </div>
        </div>
      </section>

      <section className="panel form-stack">
        <div className="panel-row-between">
          <h2 className="panel-title">2. Python 后端同步调用（/api/tools/example-hello/echo）</h2>
          <button
            type="button"
            className="btn btn-primary"
            disabled={echoLoading || !text.trim()}
            onClick={handleEcho}
          >
            <Send size={14} /> {echoLoading ? '请求中…' : '发送到 Python'}
          </button>
        </div>
        {echoError && <div className="alert alert-error">{echoError}</div>}
        {echoResult && (
          <pre className="mini-pre">{JSON.stringify(echoResult, null, 2)}</pre>
        )}
      </section>

      <section className="panel form-stack">
        <div className="panel-row-between">
          <h2 className="panel-title">3. 后台长任务与进度条（适合音视频 / 批处理 / AI）</h2>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={taskRunner.isRunning}
            onClick={handleStartTask}
          >
            <Play size={14} /> {taskRunner.isRunning ? '执行中…' : '启动示例长任务'}
          </button>
        </div>
        {taskRunner.error && <div className="alert alert-error">{taskRunner.error}</div>}
        {taskRunner.task && (
          <div className="task-box">
            <div className="task-header">
              <span>
                状态：<strong>{taskRunner.task.status}</strong> · {taskRunner.task.message}
              </span>
              <strong>{taskRunner.task.progress}%</strong>
            </div>
            <div className="progress-track">
              <div
                className="progress-fill"
                style={{ width: `${taskRunner.task.progress}%` }}
              />
            </div>
            {taskRunner.task.logs.length > 0 && (
              <pre className="mini-pre">{taskRunner.task.logs.join('\n')}</pre>
            )}
            {taskRunner.task.result !== null && taskRunner.task.result !== undefined && (
              <pre className="mini-pre">{JSON.stringify(taskRunner.task.result, null, 2)}</pre>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

const tool: ToolDefinition = {
  meta,
  component: ExampleHelloTool,
};

export default tool;
