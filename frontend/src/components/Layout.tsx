import type { ReactNode } from 'react';
import {
  Home,
  Moon,
  Search,
  Settings,
  Sun,
  Wrench,
} from 'lucide-react';
import { getToolsByCategory } from '../core/registry';
import { TOOL_CATEGORIES, type HealthResponse } from '../core/types';
import type { ThemeMode } from '../core/storage';

export type ActiveRoute =
  | { type: 'home' }
  | { type: 'settings' }
  | { type: 'tool'; toolId: string };

interface LayoutProps {
  route: ActiveRoute;
  health: HealthResponse | null;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onNavigate: (route: ActiveRoute) => void;
  onOpenSearch: () => void;
  children: ReactNode;
}

export function Layout({
  route,
  health,
  theme,
  onToggleTheme,
  onNavigate,
  onOpenSearch,
  children,
}: LayoutProps) {
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <button
          type="button"
          className="brand"
          onClick={() => onNavigate({ type: 'home' })}
        >
          <span className="brand-logo">
            <Wrench size={18} />
          </span>
          <div className="brand-text">
            <span className="brand-title">Local Toolbox</span>
            <span className="brand-sub">离线工具箱</span>
          </div>
        </button>

        <button type="button" className="search-trigger" onClick={onOpenSearch}>
          <span className="search-trigger-left">
            <Search size={14} /> 搜索工具…
          </span>
          <kbd className="kbd">Ctrl K</kbd>
        </button>

        <nav className="nav-scroll">
          <button
            type="button"
            className={`nav-item ${route.type === 'home' ? 'active' : ''}`}
            onClick={() => onNavigate({ type: 'home' })}
          >
            <Home size={16} />
            <span>首页总览</span>
          </button>

          {TOOL_CATEGORIES.map((category) => {
            const tools = getToolsByCategory(category.id);
            if (tools.length === 0) return null;
            return (
              <div key={category.id} className="nav-group">
                <div className="nav-group-label">{category.label}</div>
                {tools.map((tool) => {
                  const Icon = tool.meta.icon;
                  const active = route.type === 'tool' && route.toolId === tool.meta.id;
                  return (
                    <button
                      key={tool.meta.id}
                      type="button"
                      className={`nav-item ${active ? 'active' : ''}`}
                      onClick={() => onNavigate({ type: 'tool', toolId: tool.meta.id })}
                    >
                      <Icon size={16} />
                      <span className="nav-item-label">{tool.meta.name}</span>
                    </button>
                  );
                })}
              </div>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <div
            className="backend-pill"
            title={
              health
                ? `Python ${health.python_version} · 已挂载 ${health.loaded_tools.length} 个后端工具`
                : 'Python 后端未连接（仅纯前端工具可用）'
            }
          >
            <span className={`status-dot ${health ? 'online' : 'offline'}`} />
            <span>{health ? `Python 引擎在线 (${health.loaded_tools.length})` : 'Python 引擎离线'}</span>
          </div>

          <div className="footer-actions">
            <button
              type="button"
              className={`nav-item compact ${route.type === 'settings' ? 'active' : ''}`}
              onClick={() => onNavigate({ type: 'settings' })}
            >
              <Settings size={15} />
              <span>设置</span>
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={onToggleTheme}
              title={theme === 'dark' ? '切换亮色主题' : '切换暗色主题'}
            >
              {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
            </button>
          </div>
        </div>
      </aside>

      <main className="main-area">
        <div className="main-container">{children}</div>
      </main>
    </div>
  );
}
