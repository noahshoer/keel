// The line under the filter field: how many tasks the query matches, or,
// while it doesn't read, that it isn't applied (the page keeps what it had).

export function filterLine(counts: { shown: number; total: number }, problem: string | null): string {
  const of = `${counts.shown} of ${counts.total}`;
  return problem === null ? `${of} tasks match` : `Not applied. The page still shows ${of} tasks.`;
}
