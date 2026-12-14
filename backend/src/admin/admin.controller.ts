import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Inject,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  AuthGuard,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import {
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { DRIZZLE } from '../database/database.constants.js';
import type { DrizzleDb } from '../database/database.types.js';
import {
  accountBans,
  barriers,
  barrierStatuses,
  roles,
  session,
  user,
  userRoles,
} from '../database/schema.js';
import { AdminGuard, adminMembershipLock, assertAdmin } from './admin.guard.js';

const managedRoles = ['ADMIN', 'VOLUNTEER'] as const;
const statuses = ['REPORTED', 'CONFIRMED', 'DISPUTED', 'RESOLVED'] as const;

class RoleChange {
  @IsBoolean()
  enabled!: unknown;
}
class BanChange {
  @IsBoolean()
  blocked!: unknown;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string;
}
class StatusChange {
  @IsIn(statuses)
  status!: (typeof statuses)[number];
}

@Controller('admin')
@UseGuards(AuthGuard, AdminGuard)
export class AdminController {
  constructor(@Inject(DRIZZLE) private readonly db: DrizzleDb) {}

  @Get('overview')
  async overview() {
    const result = await this.db.execute(sql`
      SELECT
        count(*) FILTER (WHERE s.code = 'REPORTED')::int AS reported,
        count(*) FILTER (WHERE s.code = 'DISPUTED')::int AS disputed,
        count(*) FILTER (WHERE s.code = 'RESOLVED')::int AS resolved,
        (SELECT count(*)::int FROM account_bans) AS blocked
      FROM barriers b JOIN barrier_statuses s ON s.id = b.status_id
    `);
    return result.rows[0];
  }

  @Get('accounts')
  async accounts(
    @Query('q') query = '',
    @Query('page') rawPage = '1',
    @Query('blocked') blocked = '',
  ) {
    const page = Math.max(1, Math.min(500, Number.parseInt(rawPage, 10) || 1));
    const match = '%' + query.trim().slice(0, 100) + '%';
    const result = await this.db.execute(sql`
      SELECT u.id, u.name, u.email, b.user_id IS NOT NULL AS blocked, b.reason,
        ARRAY(SELECT r.code FROM user_roles ur JOIN roles r ON ur.role_id = r.id
              WHERE ur.user_id = u.id AND r.code IN ('ADMIN', 'VOLUNTEER')) AS roles
      FROM "user" u LEFT JOIN account_bans b ON b.user_id = u.id
      WHERE (u.name ILIKE ${match} OR u.email ILIKE ${match})
        AND (${blocked} <> 'true' OR b.user_id IS NOT NULL)
      ORDER BY u."createdAt" DESC, u.id
      LIMIT 51 OFFSET ${(page - 1) * 50}
    `);
    return { rows: result.rows.slice(0, 50), hasMore: result.rows.length > 50 };
  }

  @Put('accounts/:id/roles/:code')
  async setRole(
    @Session() current: UserSession,
    @Param('id') id: string,
    @Param('code') code: string,
    @Body() { enabled }: RoleChange,
  ) {
    if (!managedRoles.some((role) => role === code))
      throw new BadRequestException('Nieznana rola.');
    return this.db.transaction(async (tx) => {
      await tx.execute(adminMembershipLock);
      const adminId = await assertAdmin(tx, current.user.id);
      const [target] = await tx
        .select({ id: user.id })
        .from(user)
        .where(eq(user.id, id))
        .for('update');
      if (!target) throw new NotFoundException('Konto nie istnieje.');
      const [role] = await tx
        .select({ id: roles.id })
        .from(roles)
        .where(eq(roles.code, code));
      if (!role) throw new ConflictException('Rola jest niedostępna.');
      const membership = and(
        eq(userRoles.userId, id),
        eq(userRoles.roleId, role.id),
      );
      if (enabled) {
        const [ban] = await tx
          .select({ id: accountBans.userId })
          .from(accountBans)
          .where(eq(accountBans.userId, id));
        if (ban && code === 'ADMIN')
          throw new ConflictException('Najpierw odblokuj konto.');
        await tx
          .insert(userRoles)
          .values({ userId: id, roleId: role.id })
          .onConflictDoNothing();
      } else {
        if (role.id === adminId && id === current.user.id) {
          const [other] = await tx
            .select({ id: userRoles.userId })
            .from(userRoles)
            .leftJoin(accountBans, eq(accountBans.userId, userRoles.userId))
            .where(
              and(
                eq(userRoles.roleId, adminId),
                sql`${userRoles.userId} <> ${id}`,
                isNull(accountBans.userId),
              ),
            )
            .limit(1);
          if (!other)
            throw new ConflictException(
              'Nie można odebrać roli ostatniemu administratorowi.',
            );
        }
        await tx.delete(userRoles).where(membership);
      }
      return { ok: true };
    });
  }

  @Put('accounts/:id/block')
  async setBlocked(
    @Session() current: UserSession,
    @Param('id') id: string,
    @Body() { blocked, reason }: BanChange,
  ) {
    return this.db.transaction(async (tx) => {
      await tx.execute(adminMembershipLock);
      await assertAdmin(tx, current.user.id);
      const [target] = await tx
        .select({ id: user.id })
        .from(user)
        .where(eq(user.id, id))
        .for('update');
      if (!target) throw new NotFoundException('Konto nie istnieje.');
      if (blocked) {
        if (id === current.user.id)
          throw new ConflictException('Nie można zablokować własnego konta.');
        const note = reason?.trim() || null;
        await tx
          .insert(accountBans)
          .values({ userId: id, reason: note })
          .onConflictDoUpdate({
            target: accountBans.userId,
            set: { reason: note },
          });
        await tx.delete(session).where(eq(session.userId, id));
      } else {
        await tx.delete(accountBans).where(eq(accountBans.userId, id));
      }
      return { ok: true };
    });
  }

  @Get('barriers')
  async listBarriers(
    @Query('status') status = '',
    @Query('page') rawPage = '1',
  ) {
    const page = Math.max(1, Math.min(500, Number.parseInt(rawPage, 10) || 1));
    if (status && !statuses.some((code) => code === status))
      throw new BadRequestException('Nieznany status.');
    const result = await this.db.execute(sql`
      SELECT b.id, b.description, c.name AS category, s.code AS status
      FROM barriers b JOIN barrier_categories c ON c.id = b.category_id
      JOIN barrier_statuses s ON s.id = b.status_id
      WHERE (${status} = '' OR s.code = ${status})
      ORDER BY b.created_at DESC, b.id
      LIMIT 51 OFFSET ${(page - 1) * 50}
    `);
    return { rows: result.rows.slice(0, 50), hasMore: result.rows.length > 50 };
  }

  @Put('barriers/:id/status')
  async setStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() { status }: StatusChange,
  ) {
    const [target] = await this.db
      .select({ id: barrierStatuses.id })
      .from(barrierStatuses)
      .where(eq(barrierStatuses.code, status));
    if (!target) throw new ConflictException('Status jest niedostępny.');
    const now = new Date();
    const [row] = await this.db
      .update(barriers)
      .set({
        statusId: target.id,
        deactivatedAt: status === 'RESOLVED' ? now : null,
        confirmedAt: status === 'CONFIRMED' ? now : null,
        updatedAt: now,
      })
      .where(eq(barriers.id, id))
      .returning({ id: barriers.id });
    if (!row) throw new NotFoundException('Bariera nie istnieje.');
    return { ok: true };
  }
}
