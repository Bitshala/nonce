import { MigrationInterface, QueryRunner } from 'typeorm';

export class Migrations1795910400000 implements MigrationInterface {
    name = 'Migrations1795910400000';

    /**
     * Moves the live Building Bitcoin in Rust cohort (season 2) off GitHub
     * Classroom and onto the in-house classroom, the same way
     * `Migrations1792627200000` moved MLN season 4.
     *
     * The cohort was created before the BBR config switched to INHOUSE, and the
     * config is only read when a cohort is created, so it is still on
     * CLASSROOM (with a placeholder `classroomId`). Nothing was ever recorded
     * through Classroom, so students simply start in-house.
     *
     * The cohort is pinned by id rather than by type so that no other BBR
     * cohort can be picked up. The CLASSROOM and graduation guards make a
     * re-run a no-op.
     *
     * Clearing `classroomId` is what stops the six-hourly Classroom sync, which
     * returns early, without rescheduling, for a cohort that has none.
     *
     * The assignments themselves are seeded afterwards with
     * `POST /admin/cohorts/:cohortId/sync-assignments`. That reads the cohort
     * config, which a migration cannot.
     */
    public async up(queryRunner: QueryRunner): Promise<void> {
        // Not yet past the end of graduation day in IST (18:29:59.999 UTC),
        // the same cut-off the assignment deadlines use.
        const cohorts: { id: string }[] = await queryRunner.query(`
            SELECT c."id"
            FROM "cohort" c
            JOIN "cohort_week" g
              ON g."cohortId" = c."id" AND g."type" = 'GRADUATION'
            WHERE c."id" = 'd916fc48-d86b-419c-a8ae-71061b051e19'
              AND c."type" = 'BUILDING_BITCOIN_IN_RUST'
              AND c."assignmentBackend" = 'CLASSROOM'
              AND g."scheduledDate" + interval '18 hours 29 minutes 59.999 seconds' > now()
        `);
        if (cohorts.length === 0) return;
        const ids = cohorts.map((c) => c.id);

        await queryRunner.query(
            `
            UPDATE "cohort"
            SET "assignmentBackend" = 'INHOUSE',
                "classroomId" = NULL,
                "updatedAt" = now()
            WHERE "id" = ANY($1)
        `,
            [ids],
        );

        await queryRunner.query(
            `
            UPDATE "cohort_week"
            SET "classroomAssignmentId" = NULL,
                "classroomInviteLink" = NULL,
                "classroomAssignmentUrl" = NULL,
                "updatedAt" = now()
            WHERE "cohortId" = ANY($1)
        `,
            [ids],
        );

        // Already all zero on prod; kept so that a Classroom sync landing
        // before deploy cannot leave anything behind.
        await queryRunner.query(
            `
            UPDATE "exercise_score"
            SET "isSubmitted" = false,
                "isPassing" = false,
                "classroomRepositoryUrl" = NULL,
                "updatedAt" = now()
            WHERE "cohortId" = ANY($1)
        `,
            [ids],
        );

        // The sync would stop by itself on its next run; cancelling the queued
        // ones just ends it now.
        await queryRunner.query(
            `
            UPDATE "api_task"
            SET "status" = 'CANCELLED',
                "updatedAt" = now()
            WHERE "type" = 'SYNC_CLASSROOM_SCORES'
              AND "status" IN ('UNPROCESSED', 'FAILED')
              AND "data"->>'cohortId' = ANY($1)
        `,
            [ids],
        );
    }

    /**
     * Nothing to restore: the cohort had no Classroom data, and a moved cohort
     * is indistinguishable from one created in-house. The recovery point is
     * the database snapshot taken before deploying.
     */
    public async down(): Promise<void> {
        // no-op
    }
}
