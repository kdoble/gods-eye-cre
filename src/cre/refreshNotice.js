// Use the timestamp on the retained result, not the failed request.
export function refreshNotice(section) {
  const { refresh, status, retrievedAt } = section;
  if (!['failed', 'throttled'].includes(refresh?.status)) return '';
  const when = refresh.attemptedAt ? ' at ' + refresh.attemptedAt : '';
  const retained =
    status === 'unavailable' || !retrievedAt
      ? 'Data unavailable'
      : 'Showing data retrieved ' + retrievedAt;
  return `Refresh ${refresh.status}${when}. ${retained}.`;
}
