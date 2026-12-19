import type { ComponentType } from 'react';
import type { LucideIcon } from 'lucide-react';

export type ToolCategory = 'dev' | 'media' | 'ai' | 'daily' | 'example';

export interface CategoryInfo {
  id: ToolCategory;
  label: string;
  description: string;
}

export const TOOL_CATEGORIES: CategoryInfo[] = [
  { id: 'dev', label: '开发与文本', description: 'JSON、编解码、正则、时间戳、Diff 等' },
  { id: 'media', label: '文件与媒体', description: '图片、PDF、音视频转换与批量处理' },
  { id: 'ai', label: 'AI 与自动化', description: '本地模型、OCR、工作流与脚本' },
  { id: 'daily', label: '日常效率', description: '计算器、单位换算、随机生成、小记事' },
  { id: 'example', label: '示例模板', description: '用于验证前后端联调与作为新工具参考' },
];

export interface ToolMeta {
  /** Unique kebab-case ID, also used as URL hash and optional backend `/api/tools/<id>` prefix */
  id: string;
  name: string;
  description: string;
  category: ToolCategory;
  icon: LucideIcon;
  keywords: string[];
  /** Indicates whether this tool calls the local Python backend */
  requiresBackend?: boolean;
}

export interface ToolDefinition {
  meta: ToolMeta;
  component: ComponentType;
}

export interface HealthResponse {
  status: string;
  python_version: string;
  platform: string;
  loaded_tools: string[];
  failed_tools: Record<string, string>;
  mcp_tools?: string[];
}

export interface AppSettings {
  default_output_dir: string;
  ffmpeg_path: string;
  ollama_base_url: string;
  custom: Record<string, string>;
}

export type TaskStatus = 'pending' | 'running' | 'completed' | 'failed';

export interface TaskRecord {
  id: string;
  tool_id: string;
  name: string;
  status: TaskStatus;
  progress: number;
  message: string;
  logs: string[];
  result: unknown;
  error: string | null;
  created_at: number;
  updated_at: number;
}
