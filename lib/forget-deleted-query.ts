import type { QueryClient, QueryKey } from "@tanstack/react-query";

/**
 * Drops a deleted record's detail query from the cache without refetching it.
 *
 * Calling `removeQueries` straight away is not enough: the detail page is
 * still mounted when the delete succeeds (it navigates afterwards), and its
 * next render rebuilds the removed query and fetches it again, which 404s.
 * So while the query has observers we leave it in the cache (callers must keep
 * it out of their `invalidateQueries`) and remove it as soon as the last
 * observer goes away.
 */
export function forgetDeletedQuery(
  queryClient: QueryClient,
  queryKey: QueryKey,
): void {
  const cache = queryClient.getQueryCache();
  const query = cache.find({ queryKey, exact: true });
  if (!query) return;

  void queryClient.cancelQueries({ queryKey, exact: true });

  if (query.getObserversCount() === 0) {
    queryClient.removeQueries({ queryKey, exact: true });
    return;
  }

  const unsubscribe = cache.subscribe((event) => {
    if (event.query !== query) return;
    if (event.type === "removed") {
      unsubscribe();
      return;
    }
    if (event.type === "observerRemoved" && query.getObserversCount() === 0) {
      unsubscribe();
      queryClient.removeQueries({ queryKey, exact: true });
    }
  });
}

/** `invalidateQueries` predicate that skips one exact query key. */
export function exceptQueryKey(queryKey: QueryKey) {
  const hash = JSON.stringify(queryKey);
  return (query: { queryKey: QueryKey }) =>
    JSON.stringify(query.queryKey) !== hash;
}
