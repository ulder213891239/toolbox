import type { ToolCategory, ToolDefinition } from './types';

// Auto-discover every tool under `src/tools/*/index.tsx` and local git-ignored `src/tools_private/*/index.tsx`.
// Adding a new tool requires ZERO edits to this file or the navigation bar.
const modules = import.meta.glob<{ default: ToolDefinition }>(
  ['../tools/*/index.tsx', '../tools_private/*/index.tsx'],
  {
    eager: true,
  }
);

const discovered: ToolDefinition[] = Object.values(modules)
  .map((mod) => mod.default)
  .filter((tool): tool is ToolDefinition => Boolean(tool && tool.meta && tool.component))
  .sort((a, b) => a.meta.name.localeCompare(b.meta.name, 'zh-CN'));

export const ALL_TOOLS: ToolDefinition[] = discovered;

export function getToolById(id: string): ToolDefinition | undefined {
  return ALL_TOOLS.find((tool) => tool.meta.id === id);
}

export function getToolsByCategory(category: ToolCategory): ToolDefinition[] {
  return ALL_TOOLS.filter((tool) => tool.meta.category === category);
}

export function searchTools(query: string): ToolDefinition[] {
  const q = query.trim().toLowerCase();
  if (!q) return ALL_TOOLS;
  return ALL_TOOLS.filter(({ meta }) => {
    const haystack = [meta.id, meta.name, meta.description, ...meta.keywords]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}
