class MigrationError extends Error {
  public migrationId;

  public date: Date;

  constructor(migrationId = null, ...params) {
    // Pass remaining arguments (including vendor specific ones) to parent constructor
    super(...params);

    // Maintains proper stack trace for where our error was thrown (only available on V8)
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, MigrationError);
    }

    this.name = 'MigrationError';
    this.migrationId = migrationId;
    this.date = new Date();
  }
}

export const createMigrationRunner = ({
  completedIds,
  logger = console,
  migrationRepository,
  onMigrationComplete,
  unchainedAPI,
}) => ({
  operationFactory(action) {
    const migrationContext = { logger, unchainedAPI };

    return (migration) => async () => {
      try {
        await migration[action](migrationContext);
        await onMigrationComplete(migration.id, action);
        return migration.id;
      } catch (e) {
        throw new MigrationError(migration.id, e.message);
      }
    };
  },
  migrateToLatest() {
    return migrationRepository
      .allMigrations()
      .filter(({ id }) => !completedIds.has(id))
      .map(this.operationFactory('up'));
  },
  async run() {
    const migrations = this.migrateToLatest();

    const mostRecentId = await migrations.reduce(
      (idPromise, migration) => Promise.resolve(idPromise).then(migration),
      null,
    );

    return [mostRecentId, migrations.length];
  },
});
