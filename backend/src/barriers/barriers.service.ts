import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, eq, sql, type SQL } from 'drizzle-orm';
import { DRIZZLE } from '../database/database.constants.js';
import type { DrizzleDb } from '../database/database.types.js';
import {
  barrierCategories,
  barriers,
  barrierStatuses,
  barrierVerifications,
  roles,
  userRoles,
} from '../database/schema.js';

export type CreateBarrierInput = {
  categoryCode: string;
  description: string;
  lat: number;
  lng: number;
  source?: 'VOICE' | 'MANUAL' | 'PHOTO';
  isTemporary?: boolean;
  expiresAt?: string | null;
  gpsAccuracyM?: number | null;
  userId: string;
};

export type CreateVerificationInput = {
  barrierId: string;
  userId: string;
  action: 'CONFIRM' | 'DENY' | 'RESOLVED';
  note?: string | null;
  photoStorageKey?: string | null;
};

const DUPLICATE_RADIUS_METERS = 10;
const RESOLUTION_VOTE_THRESHOLD = 3;

function removalVotes(barrierId: SQL) {
  return sql`(
    SELECT count(*)::int
    FROM barrier_verifications v
    WHERE v.barrier_id = ${barrierId} AND v.action = 'DENY'
      AND NOT EXISTS (
        SELECT 1 FROM barrier_verifications confirmed
        WHERE confirmed.barrier_id = v.barrier_id
          AND confirmed.user_id = v.user_id AND confirmed.action = 'CONFIRM'
          AND (confirmed.created_at, confirmed.id) > (v.created_at, v.id)
      )
  )`;
}

@Injectable()
export class BarriersService {
  constructor(@Inject(DRIZZLE) private readonly db: DrizzleDb) {}

  listCategories() {
    return this.db.select().from(barrierCategories);
  }

  listStatuses() {
    return this.db.select().from(barrierStatuses);
  }

  async listNearby(
    lat: number,
    lng: number,
    radiusMeters = 500,
    statusCode?: string,
  ) {
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      throw new BadRequestException('lat and lng are required numbers');
    }

    const statusFilter =
      statusCode && statusCode.trim() ? statusCode.trim().toUpperCase() : null;

    if (
      statusFilter &&
      !['REPORTED', 'CONFIRMED', 'RESOLVED', 'DISPUTED'].includes(statusFilter)
    ) {
      throw new BadRequestException('Unknown statusCode');
    }

    const result = await this.db.execute(sql`
      SELECT
        b.id,
        b.description,
        b.source,
        b.is_temporary,
        b.expires_at,
        b.created_at,
        b.updated_at,
        c.code AS category_code,
        c.name AS category_name,
        s.code AS status_code,
        s.name AS status_name,
        ${removalVotes(sql`b.id`)} AS removal_votes,
        ${RESOLUTION_VOTE_THRESHOLD}::int AS resolution_vote_threshold,
        ST_Y(b.location::geometry) AS lat,
        ST_X(b.location::geometry) AS lng
      FROM barriers b
      JOIN barrier_categories c ON c.id = b.category_id
      JOIN barrier_statuses s ON s.id = b.status_id
      WHERE b.deactivated_at IS NULL
        AND ST_DWithin(
          b.location,
          ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography,
          ${radiusMeters}
        )
        AND (${statusFilter}::text IS NULL OR s.code = ${statusFilter})
      ORDER BY b.created_at DESC
      LIMIT 200
    `);

    return result.rows;
  }

  /** Final moderation requires a volunteer role. */
  async assertVolunteer(userId: string) {
    const [row] = await this.db
      .select({ code: roles.code })
      .from(userRoles)
      .innerJoin(roles, eq(userRoles.roleId, roles.id))
      .where(and(eq(userRoles.userId, userId), eq(roles.code, 'VOLUNTEER')))
      .limit(1);
    if (!row) {
      throw new ForbiddenException(
        'Weryfikacja barier wymaga profilu wolontariusza.',
      );
    }
  }

  async getById(id: string) {
    const result = await this.db.execute(sql`
      SELECT
        b.id,
        b.description,
        b.source,
        b.is_temporary,
        b.expires_at,
        b.created_at,
        b.updated_at,
        b.reported_by_user_id,
        c.code AS category_code,
        c.name AS category_name,
        s.code AS status_code,
        s.name AS status_name,
        ${removalVotes(sql`b.id`)} AS removal_votes,
        ${RESOLUTION_VOTE_THRESHOLD}::int AS resolution_vote_threshold,
        ST_Y(b.location::geometry) AS lat,
        ST_X(b.location::geometry) AS lng
      FROM barriers b
      JOIN barrier_categories c ON c.id = b.category_id
      JOIN barrier_statuses s ON s.id = b.status_id
      WHERE b.id = ${id}::uuid
      LIMIT 1
    `);

    const row = result.rows[0];
    if (!row) throw new NotFoundException('Barrier not found');
    return row;
  }

  async create(input: CreateBarrierInput) {
    const {
      categoryCode,
      description,
      lat,
      lng,
      userId,
      source = 'MANUAL',
      isTemporary = false,
      expiresAt = null,
      gpsAccuracyM = null,
    } = input;

    if (!description?.trim()) {
      throw new BadRequestException('description is required');
    }
    if (!userId) {
      throw new BadRequestException('Authentication required');
    }
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      throw new BadRequestException('lat and lng are required numbers');
    }
    if (isTemporary && !expiresAt) {
      throw new BadRequestException(
        'expiresAt is required when isTemporary=true',
      );
    }

    const [category] = await this.db
      .select()
      .from(barrierCategories)
      .where(eq(barrierCategories.code, categoryCode))
      .limit(1);
    if (!category) {
      throw new BadRequestException(`Unknown categoryCode: ${categoryCode}`);
    }

    const [status] = await this.db
      .select()
      .from(barrierStatuses)
      .where(eq(barrierStatuses.code, 'REPORTED'))
      .limit(1);
    if (!status) {
      throw new BadRequestException('Status REPORTED missing — run db:seed');
    }

    const near = await this.db.execute(sql`
      SELECT id
      FROM barriers
      WHERE deactivated_at IS NULL
        AND category_id = ${category.id}::uuid
        AND ST_DWithin(
          location,
          ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography,
          ${DUPLICATE_RADIUS_METERS}
        )
      LIMIT 1
    `);
    if (near.rows[0]) {
      throw new ConflictException('Similar barrier already exists within 10m');
    }

    const inserted = await this.db.execute(sql`
      INSERT INTO barriers (
        category_id,
        status_id,
        reported_by_user_id,
        description,
        location,
        gps_accuracy_m,
        source,
        is_temporary,
        expires_at
      ) VALUES (
        ${category.id}::uuid,
        ${status.id}::uuid,
        ${userId},
        ${description.trim()},
        ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography,
        ${gpsAccuracyM},
        ${source}::barrier_source,
        ${isTemporary},
        ${expiresAt}
      )
      RETURNING id
    `);

    const id = inserted.rows[0]?.id as string | undefined;
    if (!id) throw new BadRequestException('Failed to create barrier');
    return this.getById(id);
  }

  async createVerification(input: CreateVerificationInput) {
    const {
      barrierId,
      userId,
      action,
      note = null,
      photoStorageKey = null,
    } = input;

    if (!userId) {
      throw new BadRequestException('Authentication required');
    }

    if (action === 'RESOLVED' || photoStorageKey) {
      await this.assertVolunteer(userId);
    }

    return this.db.transaction(async (tx) => {
      const [barrier] = await tx
        .select({ id: barriers.id, deactivatedAt: barriers.deactivatedAt })
        .from(barriers)
        .where(eq(barriers.id, barrierId))
        .for('update');
      if (!barrier) throw new NotFoundException('Barrier not found');
      if (barrier.deactivatedAt) {
        throw new ConflictException(
          'Ta bariera została już oznaczona jako rozwiązana.',
        );
      }

      if (action === 'RESOLVED') {
        const [result] = (
          await tx.execute(sql`
          SELECT ${removalVotes(sql`${barrierId}::uuid`)} AS count
        `)
        ).rows;
        if (Number(result?.count ?? 0) < RESOLUTION_VOTE_THRESHOLD) {
          throw new ConflictException(
            'Do rozwiązania bariery potrzeba co najmniej trzech głosów „Nie ma już”.',
          );
        }
      }

      const [vote] = await tx
        .insert(barrierVerifications)
        .values({ barrierId, userId, action, note, photoStorageKey })
        .onConflictDoUpdate({
          target: [
            barrierVerifications.barrierId,
            barrierVerifications.userId,
            barrierVerifications.action,
          ],
          set: {
            createdAt: sql`clock_timestamp()`,
            ...(note !== null ? { note } : {}),
            ...(photoStorageKey !== null ? { photoStorageKey } : {}),
          },
        })
        .returning();

      if (action === 'RESOLVED') {
        const [resolved] = await tx
          .select({ id: barrierStatuses.id })
          .from(barrierStatuses)
          .where(eq(barrierStatuses.code, 'RESOLVED'));
        if (!resolved)
          throw new ConflictException('Brakuje statusu Rozwiązana.');
        const now = new Date();
        await tx
          .update(barriers)
          .set({ statusId: resolved.id, deactivatedAt: now, updatedAt: now })
          .where(eq(barriers.id, barrierId));
      }
      return vote;
    });
  }

  listVerifications(barrierId: string) {
    return this.db
      .select()
      .from(barrierVerifications)
      .where(eq(barrierVerifications.barrierId, barrierId));
  }
}
