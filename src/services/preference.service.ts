import { eq, and } from 'drizzle-orm';
import { db as defaultDb } from '../db/index.js';
import { userPreferences, UserPreference } from '../db/schema.js';

export interface SetPreferenceDto {
  userId: string;
  notificationType: string;
  channel?: string;
  enabled: boolean;
}

export class PreferenceService {
  constructor(private database = defaultDb) {}

  async isNotificationEnabled(
    userId: string,
    notificationType: string,
    channel = 'EMAIL'
  ): Promise<boolean> {
    const [pref] = await this.database
      .select()
      .from(userPreferences)
      .where(
        and(
          eq(userPreferences.userId, userId),
          eq(userPreferences.notificationType, notificationType),
          eq(userPreferences.channel, channel)
        )
      );

    // Default to enabled if no explicit preference override exists
    return pref ? pref.enabled : true;
  }

  async getUserPreferences(userId: string): Promise<UserPreference[]> {
    return this.database
      .select()
      .from(userPreferences)
      .where(eq(userPreferences.userId, userId));
  }

  async setPreference(dto: SetPreferenceDto): Promise<UserPreference> {
    const channel = dto.channel || 'EMAIL';

    const [existing] = await this.database
      .select()
      .from(userPreferences)
      .where(
        and(
          eq(userPreferences.userId, dto.userId),
          eq(userPreferences.notificationType, dto.notificationType),
          eq(userPreferences.channel, channel)
        )
      );

    if (existing) {
      const [updated] = await this.database
        .update(userPreferences)
        .set({
          enabled: dto.enabled,
          updatedAt: new Date(),
        })
        .where(eq(userPreferences.id, existing.id))
        .returning();
      return updated;
    }

    const [inserted] = await this.database
      .insert(userPreferences)
      .values({
        userId: dto.userId,
        notificationType: dto.notificationType,
        channel,
        enabled: dto.enabled,
      })
      .returning();

    return inserted;
  }
}
