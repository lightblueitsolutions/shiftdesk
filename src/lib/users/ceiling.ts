/**
 * BUG-04: "you can only hand out what you hold". Mirrors the database's
 * app.role_within_caller so forms can grey out what would be refused; the
 * database stays the real enforcement.
 */
export type Grantor = { isEntityAdmin: boolean; permissions: ReadonlySet<string> };

export function roleWithinActor(actor: Grantor, roleCodes: readonly string[]): boolean {
  return actor.isEntityAdmin || roleCodes.every((c) => actor.permissions.has(c));
}
