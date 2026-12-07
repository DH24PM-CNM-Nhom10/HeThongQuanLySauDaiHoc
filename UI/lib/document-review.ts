/** Select the next pending document using the queue order after processing. */
export function nextReviewDocument(
  rows: { id: string; status: string }[],
  processedId: string,
  statusFilter: string,
) {
  const index = rows.findIndex((row) => row.id === processedId);
  if (index < 0) return null;
  const next = [...rows.slice(index + 1), ...rows.slice(0, index)].find(
    (row) => row.status === "submitted",
  );
  if (!next) return null;
  const remaining =
    statusFilter === "submitted"
      ? rows.filter((row) => row.id !== processedId)
      : rows;
  return {
    id: next.id,
    page: Math.floor(remaining.findIndex((row) => row.id === next.id) / 10) + 1,
  };
}
