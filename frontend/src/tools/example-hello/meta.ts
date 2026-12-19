import { FlaskConical } from 'lucide-react';
import type { ToolMeta } from '../../core/types';

export const meta: ToolMeta = {
  id: 'example-hello',
  name: '极简全链路示例',
  description: '演示纯前端即时计算、Python 后端同步接口与异步长任务进度条',
  category: 'example',
  icon: FlaskConical,
  keywords: ['demo', 'example', 'hello', 'test', '示例', '模板'],
  requiresBackend: true,
};
