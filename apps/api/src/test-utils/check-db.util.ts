/**
 * Shared database verification helper for unit tests.
 *
 * Why this helper exists:
 * - Keeps DB verification assertions consistent across test files.
 * - Makes "checkDB" intent explicit in each test case, as required.
 * - Supports both sync and async readers so it can validate mocked query
 *   payloads or simulated in-memory database state snapshots.
 */
export async function checkDB<T>(
  readDatabaseSnapshot: () => T | Promise<T>,
  expectedSnapshot: T,
): Promise<void> {
  const currentSnapshot = await readDatabaseSnapshot();
  expect(currentSnapshot).toEqual(expectedSnapshot);
}

