import { useCallback, useEffect, useRef, useState, type DependencyList } from 'react';

export type AsyncState<T> =
  | { status: 'loading'; data: undefined; error: undefined }
  | { status: 'error'; data: undefined; error: Error }
  | { status: 'success'; data: T; error: undefined };

export interface AsyncResult<T> {
  state: AsyncState<T>;
  reload: () => void;
  /** Replace loaded data locally (after a successful write). */
  setData: (update: T | ((current: T) => T)) => void;
}

/** Runs an async loader, tracking loading / error / success, and ignoring stale responses. */
export function useAsync<T>(loader: () => Promise<T>, deps: DependencyList): AsyncResult<T> {
  const [state, setState] = useState<AsyncState<T>>({ status: 'loading', data: undefined, error: undefined });
  const [attempt, setAttempt] = useState(0);
  const loaderRef = useRef(loader);
  loaderRef.current = loader;

  useEffect(() => {
    let active = true;
    setState({ status: 'loading', data: undefined, error: undefined });
    loaderRef
      .current()
      .then((data) => {
        if (active) setState({ status: 'success', data, error: undefined });
      })
      .catch((error: unknown) => {
        if (active) {
          setState({
            status: 'error',
            data: undefined,
            error: error instanceof Error ? error : new Error('Something went wrong.'),
          });
        }
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, attempt]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  const setData = useCallback((update: T | ((current: T) => T)) => {
    setState((current) => {
      if (current.status !== 'success') return current;
      const next = typeof update === 'function' ? (update as (c: T) => T)(current.data) : update;
      return { status: 'success', data: next, error: undefined };
    });
  }, []);

  return { state, reload, setData };
}
