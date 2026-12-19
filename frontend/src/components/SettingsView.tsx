import { useEffect, useState } from 'react';
import { FolderOpen, Plus, RefreshCw, Save, Trash2 } from 'lucide-react';
import { api } from '../core/api';
import type { AppSettings, HealthResponse } from '../core/types';

interface SettingsViewProps {
  health: HealthResponse | null;
  onRefreshHealth: () => void;
}

export function SettingsView({ health, onRefreshHealth }: SettingsViewProps) {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [newKey, setNewKey] = useState('');
  const [newVal, setNewVal] = useState('');

  const load = async () => {
    setError(null);
    try {
      const data = await api.getSettings();
      setSettings(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : '无法读取本地后端设置，请确认 Python 后端已启动。');
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleSave = async () => {
    if (!settings) return;
    setSaving(true);
    setNotice(null);
    setError(null);
    try {
      const saved = await api.saveSettings(settings);
      setSettings(saved);
      setNotice('已保存到本地 data/settings.json');
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存失败');
    } finally {
      setSaving(false);
    }
  };

  const handleAddCustom = () => {
    if (!settings || !newKey.trim()) return;
    setSettings({
      ...settings,
      custom: {
        ...settings.custom,
        [newKey.trim()]: newVal,
      },
    });
    setNewKey('');
    setNewVal('');
  };

  const handleRemoveCustom = (key: string) => {
    if (!settings) return;
    const nextCustom = { ...settings.custom };
    delete nextCustom[key];
    setSettings({ ...settings, custom: nextCustom });
  };

  const handleOpenOutputDir = async () => {
    if (!settings?.default_output_dir) return;
    setError(null);
    try {
      await api.openPath(settings.default_output_dir);
    } catch (err) {
      setError(err instanceof Error ? err.message : '目录不存在或无法打开');
    }
  };

  return (
    <div className="page-stack">
      <div className="page-header">
        <div>
          <h1 className="page-title">设置中心</h1>
          <p className="muted-text">
            集中管理本地工具箱的共享配置（保存在本机 <code>data/settings.json</code>，不提交 Git）。
          </p>
        </div>
        <button type="button" className="btn btn-secondary" onClick={onRefreshHealth}>
          <RefreshCw size={15} /> 刷新后端状态
        </button>
      </div>

      <section className="panel">
        <h2 className="panel-title">本地 Python 引擎诊断</h2>
        {health ? (
          <div className="kv-grid">
            <div className="kv-item">
              <span className="kv-label">状态</span>
              <span className="status-text online">在线 ({health.platform})</span>
            </div>
            <div className="kv-item">
              <span className="kv-label">Python 版本</span>
              <code>{health.python_version}</code>
            </div>
            <div className="kv-item">
              <span className="kv-label">已自动挂载后端工具</span>
              <span>
                {health.loaded_tools.length > 0 ? health.loaded_tools.join(', ') : '暂无'}
              </span>
            </div>
            {health.mcp_tools && (
              <div className="kv-item">
                <span className="kv-label">已自动导出为 MCP Tools ({health.mcp_tools.length})</span>
                <code>{health.mcp_tools.join(', ') || '暂无'}</code>
              </div>
            )}
            {Object.keys(health.failed_tools).length > 0 && (
              <div className="kv-item">
                <span className="kv-label">加载失败模块</span>
                <pre className="mini-pre">{JSON.stringify(health.failed_tools, null, 2)}</pre>
              </div>
            )}
          </div>
        ) : (
          <div className="alert alert-warn">
            本地 Python 后端未连接（<code>http://127.0.0.1:8765</code>）。纯前端工具仍可离线使用；如需后端工具，请运行根目录的{' '}
            <code>.\start.ps1</code>。
          </div>
        )}
      </section>

      {error && <div className="alert alert-error">{error}</div>}
      {notice && <div className="alert alert-success">{notice}</div>}

      {settings && (
        <section className="panel form-stack">
          <h2 className="panel-title">共享路径与离线服务配置</h2>

          <label className="field">
            <span className="field-label">默认输出目录</span>
            <div className="input-with-btn">
              <input
                className="input"
                value={settings.default_output_dir}
                onChange={(e) =>
                  setSettings({ ...settings, default_output_dir: e.target.value })
                }
              />
              <button type="button" className="btn btn-secondary" onClick={handleOpenOutputDir}>
                <FolderOpen size={15} /> 打开
              </button>
            </div>
          </label>

          <label className="field">
            <span className="field-label">FFmpeg 路径（音视频类工具共用）</span>
            <input
              className="input"
              value={settings.ffmpeg_path}
              placeholder="ffmpeg 或 C:\path\to\ffmpeg.exe"
              onChange={(e) => setSettings({ ...settings, ffmpeg_path: e.target.value })}
            />
          </label>

          <label className="field">
            <span className="field-label">Ollama 地址（本地 AI 工具共用）</span>
            <input
              className="input"
              value={settings.ollama_base_url}
              placeholder="http://127.0.0.1:11434"
              onChange={(e) => setSettings({ ...settings, ollama_base_url: e.target.value })}
            />
          </label>

          <div className="field">
            <span className="field-label">自定义扩展配置（Key / Value）</span>
            <div className="custom-kv-list">
              {Object.entries(settings.custom).map(([k, v]) => (
                <div key={k} className="custom-kv-row">
                  <code className="custom-kv-key">{k}</code>
                  <input
                    className="input"
                    value={v}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        custom: { ...settings.custom, [k]: e.target.value },
                      })
                    }
                  />
                  <button
                    type="button"
                    className="icon-btn danger"
                    onClick={() => handleRemoveCustom(k)}
                    title="删除"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              ))}
            </div>
            <div className="custom-kv-row add-row">
              <input
                className="input"
                placeholder="新配置项 Key（如 ocr_model_dir）"
                value={newKey}
                onChange={(e) => setNewKey(e.target.value)}
              />
              <input
                className="input"
                placeholder="配置值 Value"
                value={newVal}
                onChange={(e) => setNewVal(e.target.value)}
              />
              <button type="button" className="btn btn-secondary" onClick={handleAddCustom}>
                <Plus size={15} /> 添加
              </button>
            </div>
          </div>

          <div className="form-actions">
            <button type="button" className="btn btn-primary" disabled={saving} onClick={handleSave}>
              <Save size={15} /> {saving ? '保存中…' : '保存设置'}
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
