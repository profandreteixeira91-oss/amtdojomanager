// Desfazer/refazer do editor do site. Mudanças seguidas no mesmo campo (mesma `key`, menos de 0,8 s entre elas)
// viram um passo só, para o Ctrl+Z não desfazer letra por letra.

import { useCallback, useRef, useState } from "react";

type State<T> = { past: T[]; present: T; future: T[] };

const LIMIT = 80;

export function useHistory<T>(initial: T) {
  const [h, setH] = useState<State<T>>({ past: [], present: initial, future: [] });
  const last = useRef({ key: "", at: 0 });

  const set = useCallback((fn: (present: T) => T, key = "") => {
    const now = Date.now();
    const coalesce = Boolean(key) && key === last.current.key && now - last.current.at < 800;
    last.current = { key, at: now };
    setH((cur) => {
      const next = fn(cur.present);
      if (Object.is(next, cur.present)) return cur;
      if (coalesce) return { ...cur, present: next, future: [] };
      return { past: [...cur.past, cur.present].slice(-LIMIT), present: next, future: [] };
    });
  }, []);

  const undo = useCallback(() => {
    last.current = { key: "", at: 0 };
    setH((cur) =>
      cur.past.length
        ? {
            past: cur.past.slice(0, -1),
            present: cur.past[cur.past.length - 1]!,
            future: [cur.present, ...cur.future],
          }
        : cur,
    );
  }, []);

  const redo = useCallback(() => {
    last.current = { key: "", at: 0 };
    setH((cur) =>
      cur.future.length
        ? { past: [...cur.past, cur.present], present: cur.future[0]!, future: cur.future.slice(1) }
        : cur,
    );
  }, []);

  return {
    present: h.present,
    set,
    undo,
    redo,
    canUndo: h.past.length > 0,
    canRedo: h.future.length > 0,
  };
}
