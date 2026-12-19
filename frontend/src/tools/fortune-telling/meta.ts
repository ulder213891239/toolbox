import { Compass } from 'lucide-react';
import type { ToolMeta } from '../../core/types';

export const meta: ToolMeta = {
  id: 'fortune-telling',
  name: '八字 · 紫微 · 黄历',
  description: '基于 iztro 与 lunar-javascript 的纯离线排盘工具，支持四柱八字、紫微十二宫、老黄历及 AI 解盘',
  category: 'daily',
  icon: Compass,
  keywords: ['算命', '八字', '四柱', '紫微斗数', '命盘', '黄历', '老黄历', '运势', 'iztro', 'lunar', 'bazi', 'ziwei'],
  requiresBackend: false,
};
