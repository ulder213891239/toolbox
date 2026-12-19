import { useCallback, useEffect, useRef, useState } from 'react';
import type { AppSettings, HealthResponse, TaskRecord } from './types';

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    ...init,
  });

  if (!response.ok) {
    let detail = `HTTP ${response.status}`;
    try {
      const data = (await response.json()) as { detail?: string };
      if (data.detail) detail = data.detail;
    } catch {
      // Ignore non-JSON error body
    }
    throw new Error(detail);
  }

  return (await response.json()) as T;
}

export const api = {
  health: () => requestJson<HealthResponse>('/api/health'),
  getSettings: () => requestJson<AppSettings>('/api/settings'),
  saveSettings: (settings: AppSettings) =>
    requestJson<AppSettings>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(settings),
    }),
  getTask: (taskId: string) => requestJson<TaskRecord>(`/api/tasks/${taskId}`),
  listTasks: () => requestJson<TaskRecord[]>('/api/tasks'),
  openPath: (path: string) =>
    requestJson<{ opened: string }>('/api/system/open-path', {
      method: 'POST',
      body: JSON.stringify({ path }),
    }),
  postTool: <TResp, TBody = unknown>(toolId: string, action: string, body?: TBody) =>
    requestJson<TResp>(`/api/tools/${toolId}/${action}`, {
      method: 'POST',
      body: body !== undefined ? JSON.stringify(body) : undefined,
    }),
  getTool: <TResp>(toolId: string, action: string) =>
    requestJson<TResp>(`/api/tools/${toolId}/${action}`),
};

/**
 * Reusable hook for tools that trigger a long-running Python backend task.
 * Automatically polls `/api/tasks/{id}` until completion or failure.
 */
export function useTaskRunner() {
  const [task, setTask] = useState<TaskRecord | null>(null);
  const [error, setError] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);

  const stopPolling = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => stopPolling, [stopPolling]);

  const start = useCallback(
    async (starter: () => Promise<TaskRecord>) => {
      stopPolling();
      setError(null);
      try {
        const initial = await starter();
        setTask(initial);
        if (initial.status === 'completed' || initial.status === 'failed') {
          return;
        }
        timerRef.current = window.setInterval(async () => {
          try {
            const latest = await api.getTask(initial.id);
            setTask(latest);
            if (latest.status === 'completed' || latest.status === 'failed') {
              stopPolling();
            }
          } catch (pollErr) {
            setError(pollErr instanceof Error ? pollErr.message : '轮询任务状态失败');
            stopPolling();
          }
        }, 250);
      } catch (startErr) {
        setError(startErr instanceof Error ? startErr.message : '启动任务失败');
      }
    },
    [stopPolling]
  );

  const reset = useCallback(() => {
    stopPolling();
    setTask(null);
    setError(null);
  }, [stopPolling]);

  const isRunning = task?.status === 'pending' || task?.status === 'running';

  return { task, error, isRunning, start, reset };
}
