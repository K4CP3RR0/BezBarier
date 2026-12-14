import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
} from '@nestjs/common';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { DRIZZLE } from '../database/database.constants.js';
import type { DrizzleDb } from '../database/database.types.js';
import { accountBans, roles, userRoles } from '../database/schema.js';

type RoleReader = Pick<DrizzleDb, 'select'>;

export async function assertAdmin(db: RoleReader, userId: string) {
  const [role] = await db
    .select({ id: roles.id })
    .from(userRoles)
    .innerJoin(roles, eq(userRoles.roleId, roles.id))
    .leftJoin(accountBans, eq(accountBans.userId, userRoles.userId))
    .where(
      and(
        eq(userRoles.userId, userId),
        eq(roles.code, 'ADMIN'),
        isNull(accountBans.userId),
      ),
    );
  if (!role)
    throw new ForbiddenException('Panel jest dostępny dla administratorów.');
  return role.id;
}

@Injectable()
export class AdminGuard implements CanActivate {
  constructor(@Inject(DRIZZLE) private readonly db: DrizzleDb) {}

  async canActivate(context: ExecutionContext) {
    const { session } = context
      .switchToHttp()
      .getRequest<{ session?: UserSession }>();
    if (!session)
      throw new ForbiddenException('Wymagany jest dostęp administratora.');
    await assertAdmin(this.db, session.user.id);
    return true;
  }
}

// Serialize writes that change admin membership or block accounts.
export const adminMembershipLock = sql`SELECT pg_advisory_xact_lock(183536113, 1)`;
