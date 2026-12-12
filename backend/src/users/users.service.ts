import {
  BadRequestException,
  Inject,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, eq, ne, sql } from 'drizzle-orm';
import { DRIZZLE } from '../database/database.constants.js';
import type { DrizzleDb } from '../database/database.types.js';
import { roles, userRoles } from '../database/schema.js';

@Injectable()
export class UsersService {
  constructor(@Inject(DRIZZLE) private readonly db: DrizzleDb) {}

  listRoles() {
    return this.db.select().from(roles).where(ne(roles.code, 'ADMIN'));
  }

  async getMyRoles(userId: string) {
    const rows = await this.db
      .select({
        roleId: roles.id,
        code: roles.code,
        name: roles.name,
        description: roles.description,
        isPrimary: userRoles.isPrimary,
        assignedAt: userRoles.assignedAt,
      })
      .from(userRoles)
      .innerJoin(roles, eq(userRoles.roleId, roles.id))
      .where(eq(userRoles.userId, userId));

    return rows;
  }

  async setPrimaryRole(userId: string, roleCode: string) {
    if (roleCode === 'ADMIN') {
      throw new ForbiddenException(
        'Rola administratora nie jest profilem dostępności.',
      );
    }

    return this.db.transaction(async (tx) => {
      await tx.execute(
        sql`SELECT id FROM "user" WHERE id = ${userId} FOR UPDATE`,
      );
      const [role] = await tx
        .select()
        .from(roles)
        .where(eq(roles.code, roleCode))
        .limit(1);

      if (!role) {
        throw new BadRequestException(`Unknown roleCode: ${roleCode}`);
      }

      const existing = await tx
        .select()
        .from(userRoles)
        .where(and(eq(userRoles.userId, userId), eq(userRoles.roleId, role.id)))
        .limit(1);

      if (roleCode === 'VOLUNTEER' && !existing[0]) {
        throw new ForbiddenException(
          'Rolę wolontariusza nadaje administrator.',
        );
      }

      await tx
        .update(userRoles)
        .set({ isPrimary: false })
        .where(eq(userRoles.userId, userId));

      if (existing[0]) {
        await tx
          .update(userRoles)
          .set({ isPrimary: true })
          .where(
            and(eq(userRoles.userId, userId), eq(userRoles.roleId, role.id)),
          );
      } else {
        await tx.insert(userRoles).values({
          userId,
          roleId: role.id,
          isPrimary: true,
        });
      }
    });
    return this.getMyRoles(userId);
  }

  async requirePrimaryRole(userId: string) {
    const mine = await this.getMyRoles(userId);
    const primary = mine.find((r) => r.isPrimary);
    if (!primary) {
      throw new NotFoundException('No primary role assigned');
    }
    return primary;
  }
}
