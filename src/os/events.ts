/**
 * Central, typed event bus of Aurora OS.
 * Apps and system services emit events; the Dynamic Island, notification
 * system and activity manager subscribe to them.
 */
import type { AppId } from './types';

export interface OSEventMap {
  'app:launch': { appId: AppId };
  'app:close': { appId: AppId };
  'notification:new': { id: string; title: string; body: string; appId?: AppId; priority: NotificationPriority; silent: boolean };
  'activity:update': { id: string };
  'activity:end': { id: string };
  'system:message': { icon: string; title: string; body?: string };
  'focus:change': { mode: FocusMode };
  'assistant:answer': { question: string };
}

export type NotificationPriority = 'low' | 'normal' | 'high' | 'critical';
export type FocusMode = 'normal' | 'work' | 'study' | 'gaming' | 'quiet';

type Handler<K extends keyof OSEventMap> = (payload: OSEventMap[K]) => void;
const handlers = new Map<keyof OSEventMap, Set<Handler<never>>>();

export const bus = {
  on<K extends keyof OSEventMap>(type: K, fn: Handler<K>) {
    if (!handlers.has(type)) handlers.set(type, new Set());
    handlers.get(type)!.add(fn as Handler<never>);
    return () => bus.off(type, fn);
  },
  off<K extends keyof OSEventMap>(type: K, fn: Handler<K>) {
    handlers.get(type)?.delete(fn as Handler<never>);
  },
  emit<K extends keyof OSEventMap>(type: K, payload: OSEventMap[K]) {
    handlers.get(type)?.forEach((fn) => {
      try {
        (fn as Handler<K>)(payload);
      } catch (e) {
        console.warn('event handler failed', type, e);
      }
    });
  },
};
