import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, Server, Sparkles } from 'lucide-react';
import { searchTools } from '../core/registry';
import type { ToolDefinition } from '../core/types';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onSelectTool: (toolId: string) => void;
}

export function CommandPalette({ open, onClose, onSelectTool }: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const results: ToolDefinition[] = useMemo(() => searchTools(query), [query]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [open]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  if (!open) return null;

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      setSelectedIndex((prev) => (results.length ? (prev + 1) % results.length : 0));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setSelectedIndex((prev) => (results.length ? (prev - 1 + results.length) % results.length : 0));
    } else if (event.key === 'Enter' && results[selectedIndex]) {
      event.preventDefault();
      onSelectTool(results[selectedIndex].meta.id);
      onClose();
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="command-palette" onClick={(e) => e.stopPropagation()} onKeyDown={handleKeyDown}>
        <div className="command-input-row">
          <Search size={18} className="muted-icon" />
          <input
            ref={inputRef}
            className="command-input"
            placeholder="搜索工具名称、描述或关键词…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <kbd className="kbd">ESC</kbd>
        </div>

        <div className="command-list">
          {results.length === 0 ? (
            <div className="empty-state-compact">没有匹配的工具</div>
          ) : (
            results.map((tool, index) => {
              const Icon = tool.meta.icon;
              return (
                <button
                  key={tool.meta.id}
                  type="button"
                  className={`command-item ${index === selectedIndex ? 'active' : ''}`}
                  onMouseEnter={() => setSelectedIndex(index)}
                  onClick={() => {
                    onSelectTool(tool.meta.id);
                    onClose();
                  }}
                >
                  <div className="command-item-left">
                    <span className="tool-icon-box">
                      <Icon size={16} />
                    </span>
                    <div className="command-item-text">
                      <span className="command-item-title">{tool.meta.name}</span>
                      <span className="command-item-desc">{tool.meta.description}</span>
                    </div>
                  </div>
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
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
