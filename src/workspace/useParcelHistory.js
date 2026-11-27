import { useCallback, useRef, useState } from "react";

export function useParcelHistory(initial) {
  const [value, update] = useState(initial);
  const current = useRef(value);
  const past = useRef([]);
  const future = useRef([]);
  const set = useCallback((next) => {
    const result = typeof next === "function" ? next(current.current) : next;
    if (JSON.stringify(result) === JSON.stringify(current.current)) return;
    past.current = [...past.current.slice(-29), current.current];
    future.current = [];
    current.current = result;
    update(result);
  }, []);
  const undo = useCallback(() => {
    if (!past.current.length) return;
    future.current.push(current.current);
    current.current = past.current.pop();
    update(current.current);
  }, []);
  const redo = useCallback(() => {
    if (!future.current.length) return;
    past.current.push(current.current);
    current.current = future.current.pop();
    update(current.current);
  }, []);
  return [
    value,
    set,
    {
      undo,
      redo,
      canUndo: !!past.current.length,
      canRedo: !!future.current.length,
    },
  ];
}
