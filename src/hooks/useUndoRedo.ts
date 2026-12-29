import { useCallback, useState } from 'react';

export interface UndoRedoState<T> {
  past: T[];
  present: T;
  future: T[];
}

export function createUndoRedoState<T>(initial: T): UndoRedoState<T> {
  return { past: [], present: initial, future: [] };
}

export function pushUndoState<T>(
  state: UndoRedoState<T>,
  next: T,
  maxHistory = 50
): UndoRedoState<T> {
  if (Object.is(state.present, next)) return state;
  const past = [...state.past, state.present];
  if (past.length > maxHistory) past.shift();
  return { past, present: next, future: [] };
}

export function undoState<T>(state: UndoRedoState<T>): UndoRedoState<T> {
  if (state.past.length === 0) return state;
  const previous = state.past[state.past.length - 1];
  const past = state.past.slice(0, -1);
  return {
    past,
    present: previous,
    future: [state.present, ...state.future].slice(0, 50),
  };
}

export function redoState<T>(state: UndoRedoState<T>): UndoRedoState<T> {
  if (state.future.length === 0) return state;
  const next = state.future[0];
  const future = state.future.slice(1);
  return {
    past: [...state.past, state.present].slice(-50),
    present: next,
    future,
  };
}

export function useUndoRedo<T>(initial: T) {
  const [state, setState] = useState<UndoRedoState<T>>(() =>
    createUndoRedoState(initial)
  );

  const set = useCallback((updater: T | ((prev: T) => T)) => {
    setState((curr) => {
      const next =
        typeof updater === 'function'
          ? (updater as (prev: T) => T)(curr.present)
          : updater;
      return pushUndoState(curr, next);
    });
  }, []);

  const reset = useCallback((next: T) => {
    setState(createUndoRedoState(next));
  }, []);

  const undo = useCallback(() => {
    setState((curr) => undoState(curr));
  }, []);

  const redo = useCallback(() => {
    setState((curr) => redoState(curr));
  }, []);

  return {
    value: state.present,
    set,
    reset,
    undo,
    redo,
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
  };
}
