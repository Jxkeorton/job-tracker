import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';

/** Page and search live in the URL so lists survive reloads and back/forward. */
export function useListParams(extra: string[] = []) {
  const [params, setParams] = useSearchParams();
  const page = Math.max(1, Number(params.get('page')) || 1);
  const q = params.get('q') ?? '';
  const filters = Object.fromEntries(extra.map((k) => [k, params.get(k) ?? '']));

  const update = useCallback(
    (changes: Record<string, string | number>) =>
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [k, v] of Object.entries(changes)) {
            if (v === '' || (v === 1 && k === 'page')) next.delete(k);
            else next.set(k, String(v));
          }
          return next;
        },
        { replace: true },
      ),
    [setParams],
  );

  return {
    page,
    q,
    filters,
    setPage: (p: number) => update({ page: p }),
    /** Sets or clears (with '') one of the extra filters and returns to page 1. */
    setFilter: (key: string, value: string) => update({ [key]: value, page: 1 }),
    setQ: useCallback((value: string) => update({ q: value, page: 1 }), [update]),
  };
}
