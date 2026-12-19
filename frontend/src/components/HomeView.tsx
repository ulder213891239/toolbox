import { Clock, PlusCircle, Server, Sparkles, Star } from 'lucide-react';
import { ALL_TOOLS, getToolById, getToolsByCategory } from '../core/registry';
import { TOOL_CATEGORIES, type ToolDefinition } from '../core/types';

interface HomeViewProps {
  favorites: string[];
  recents: string[];
  onToggleFavorite: (toolId: string) => void;
  onSelectTool: (toolId: string) => void;
}

export function HomeView({
  favorites,
  recents,
  onToggleFavorite,
  onSelectTool,
}: HomeViewProps) {
  const favoriteTools = favorites
    .map((id) => getToolById(id))
    .filter((t): t is ToolDefinition => Boolean(t));

  const recentTools = recents
    .map((id) => getToolById(id))
    .filter((t): t is ToolDefinition => Boolean(t));

  const renderCard = (tool: ToolDefinition) => {
    const Icon = tool.meta.icon;
    const isFav = favorites.includes(tool.meta.id);

    return (
      <div
        key={tool.meta.id}
        className="tool-card"
        role="button"
        tabIndex={0}
        onClick={() => onSelectTool(tool.meta.id)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelectTool(tool.meta.id);
          }
        }}
      >
        <div className="tool-card-top">
          <span className="tool-icon-box lg">
            <Icon size={18} />
          </span>
          <div className="tool-card-actions">
            <span className={`badge ${tool.meta.requiresBackend ? 'badge-backend' : 'badge-local'}`}>
              {tool.meta.requiresBackend ? (
                <>
                  <Server size={11} /> Python
                </>
              ) : (
                <>
                  <Sparkles size={11} /> 纯前端
                </>
              )}
            </span>
            <button
              type="button"
              className={`icon-btn ${isFav ? 'starred' : ''}`}
              title={isFav ? '取消收藏' : '收藏'}
              onClick={(e) => {
                e.stopPropagation();
                onToggleFavorite(tool.meta.id);
              }}
            >
              <Star size={15} fill={isFav ? 'currentColor' : 'none'} />
            </button>
          </div>
        </div>
        <h3 className="tool-card-title">{tool.meta.name}</h3>
        <p className="tool-card-desc">{tool.meta.description}</p>
      </div>
    );
  };

  return (
    <div className="page-stack">
      <section className="hero-banner">
        <div>
          <span className="hero-pill">OFFLINE FIRST · LOCAL TOOLBOX</span>
          <h1 className="hero-title">个人离线工具箱</h1>
          <p className="hero-subtitle">
            已自动加载 <strong>{ALL_TOOLS.length}</strong> 个工具。所有纯前端计算与本地 Python
            处理均在你电脑离线运行，按 <kbd className="kbd">Ctrl</kbd> + <kbd className="kbd">K</kbd> 快速直达。
          </p>
        </div>
      </section>

      {favoriteTools.length > 0 && (
        <section className="section-block">
          <h2 className="section-title">
            <Star size={16} /> 收藏工具
          </h2>
          <div className="tool-grid">{favoriteTools.map(renderCard)}</div>
        </section>
      )}

      {recentTools.length > 0 && (
        <section className="section-block">
          <h2 className="section-title">
            <Clock size={16} /> 最近使用
          </h2>
          <div className="tool-grid">{recentTools.map(renderCard)}</div>
        </section>
      )}

      {TOOL_CATEGORIES.map((category) => {
        const items = getToolsByCategory(category.id);
        if (items.length === 0) return null;
        return (
          <section key={category.id} className="section-block">
            <div className="section-header">
              <h2 className="section-title">{category.label}</h2>
              <span className="section-desc">{category.description}</span>
            </div>
            <div className="tool-grid">{items.map(renderCard)}</div>
          </section>
        );
      })}

      <section className="panel guide-panel">
        <div className="guide-header">
          <PlusCircle size={18} />
          <h3>随时往工具箱里添加新工具</h3>
        </div>
        <p className="muted-text">
          框架会自动扫描 <code>frontend/src/tools/*/index.tsx</code> 与{' '}
          <code>backend/app/tools/*/router.py</code>，新增工具无需修改主框架路由或菜单。
        </p>
        <div className="code-block">
          <code>.\scripts\new-tool.ps1 -Id my-tool -Name "我的工具" -Category dev</code>
          <code>.\scripts\new-tool.ps1 -Id pdf-merge -Name "PDF 合并" -Category media -WithBackend</code>
        </div>
        <p className="muted-text">
          详细规范见项目根目录的 <code>TOOL_GUIDE.md</code>。
        </p>
      </section>
    </div>
  );
}
