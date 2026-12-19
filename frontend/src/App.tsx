import { useCallback, useEffect, useState } from 'react';
import { Server, Sparkles, Star } from 'lucide-react';
import { CommandPalette } from './components/CommandPalette';
import { HomeView } from './components/HomeView';
import { Layout, type ActiveRoute } from './components/Layout';
import { SettingsView } from './components/SettingsView';
import { api } from './core/api';
import { getToolById } from './core/registry';
import {
  loadFavorites,
  loadRecents,
  loadTheme,
  pushRecent,
  saveFavorites,
  saveTheme,
  type ThemeMode,
} from './core/storage';
import type { HealthResponse } from './core/types';

function parseHashRoute(): ActiveRoute {
  const hash = window.location.hash.replace(/^#\/?/, '').trim();
  if (!hash || hash === 'home') return { type: 'home' };
  if (hash === 'settings') return { type: 'settings' };
  if (hash.startsWith('tool/')) {
    const toolId = hash.slice('tool/'.length);
    if (getToolById(toolId)) return { type: 'tool', toolId };
  }
  return { type: 'home' };
}

function routeToHash(route: ActiveRoute): string {
  if (route.type === 'home') return '#/home';
  if (route.type === 'settings') return '#/settings';
  return `#/tool/${route.toolId}`;
}

export function App() {
  const [route, setRoute] = useState<ActiveRoute>(() => parseHashRoute());
  const [theme, setTheme] = useState<ThemeMode>(() => loadTheme());
  const [favorites, setFavorites] = useState<string[]>(() => loadFavorites());
  const [recents, setRecents] = useState<string[]>(() => loadRecents());
  const [searchOpen, setSearchOpen] = useState(false);
  const [health, setHealth] = useState<HealthResponse | null>(null);

  const refreshHealth = useCallback(async () => {
    try {
      const data = await api.health();
      setHealth(data);
    } catch {
      setHealth(null);
    }
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    saveTheme(theme);
  }, [theme]);

  useEffect(() => {
    void refreshHealth();
    const timer = window.setInterval(() => void refreshHealth(), 15000);
    return () => window.clearInterval(timer);
  }, [refreshHealth]);

  useEffect(() => {
    const onHashChange = () => setRoute(parseHashRoute());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const navigate = useCallback((next: ActiveRoute) => {
    setRoute(next);
    window.location.hash = routeToHash(next);
    if (next.type === 'tool') {
      setRecents(pushRecent(next.toolId));
    }
  }, []);

  const toggleFavorite = useCallback((toolId: string) => {
    setFavorites((prev) => {
      const next = prev.includes(toolId)
        ? prev.filter((id) => id !== toolId)
        : [toolId, ...prev];
      saveFavorites(next);
      return next;
    });
  }, []);

  const renderContent = () => {
    if (route.type === 'home') {
      return (
        <HomeView
          favorites={favorites}
          recents={recents}
          onToggleFavorite={toggleFavorite}
          onSelectTool={(toolId) => navigate({ type: 'tool', toolId })}
        />
      );
    }

    if (route.type === 'settings') {
      return <SettingsView health={health} onRefreshHealth={refreshHealth} />;
    }

    const activeTool = getToolById(route.toolId);
    if (!activeTool) {
      return (
        <div className="panel">
          <h2>未找到该工具</h2>
          <p className="muted-text">工具 ID <code>{route.toolId}</code> 不存在或已被移除。</p>
        </div>
      );
    }

    const ToolComponent = activeTool.component;
    const Icon = activeTool.meta.icon;
    const isFav = favorites.includes(activeTool.meta.id);

    return (
      <div className="page-stack">
        <header className="tool-page-header">
          <div className="tool-page-title-row">
            <span className="tool-icon-box lg">
              <Icon size={20} />
            </span>
            <div>
              <h1 className="page-title">{activeTool.meta.name}</h1>
              <p className="muted-text">{activeTool.meta.description}</p>
            </div>
          </div>
          <div className="tool-page-actions">
            <span
              className={`badge ${activeTool.meta.requiresBackend ? 'badge-backend' : 'badge-local'}`}
            >
              {activeTool.meta.requiresBackend ? (
                <>
                  <Server size={12} /> Python 引擎
                </>
              ) : (
                <>
                  <Sparkles size={12} /> 纯前端离线
                </>
              )}
            </span>
            <button
              type="button"
              className={`btn btn-secondary ${isFav ? 'starred' : ''}`}
              onClick={() => toggleFavorite(activeTool.meta.id)}
            >
              <Star size={14} fill={isFav ? 'currentColor' : 'none'} />
              {isFav ? '已收藏' : '收藏'}
            </button>
          </div>
        </header>

        <ToolComponent />
      </div>
    );
  };

  return (
    <>
      <Layout
        route={route}
        health={health}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        onNavigate={navigate}
        onOpenSearch={() => setSearchOpen(true)}
      >
        {renderContent()}
      </Layout>

      <CommandPalette
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        onSelectTool={(toolId) => navigate({ type: 'tool', toolId })}
      />
    </>
  );
}

export default App;
