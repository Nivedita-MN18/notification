"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PreferenceService = void 0;
const drizzle_orm_1 = require("drizzle-orm");
const index_js_1 = require("../db/index.js");
const schema_js_1 = require("../db/schema.js");
class PreferenceService {
    database;
    constructor(database = index_js_1.db) {
        this.database = database;
    }
    async isNotificationEnabled(userId, notificationType, channel = 'EMAIL') {
        const [pref] = await this.database
            .select()
            .from(schema_js_1.userPreferences)
            .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_js_1.userPreferences.userId, userId), (0, drizzle_orm_1.eq)(schema_js_1.userPreferences.notificationType, notificationType), (0, drizzle_orm_1.eq)(schema_js_1.userPreferences.channel, channel)));
        // Default to enabled if no explicit preference override exists
        return pref ? pref.enabled : true;
    }
    async getUserPreferences(userId) {
        return this.database
            .select()
            .from(schema_js_1.userPreferences)
            .where((0, drizzle_orm_1.eq)(schema_js_1.userPreferences.userId, userId));
    }
    async setPreference(dto) {
        const channel = dto.channel || 'EMAIL';
        const [existing] = await this.database
            .select()
            .from(schema_js_1.userPreferences)
            .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_js_1.userPreferences.userId, dto.userId), (0, drizzle_orm_1.eq)(schema_js_1.userPreferences.notificationType, dto.notificationType), (0, drizzle_orm_1.eq)(schema_js_1.userPreferences.channel, channel)));
        if (existing) {
            const [updated] = await this.database
                .update(schema_js_1.userPreferences)
                .set({
                enabled: dto.enabled,
                updatedAt: new Date(),
            })
                .where((0, drizzle_orm_1.eq)(schema_js_1.userPreferences.id, existing.id))
                .returning();
            return updated;
        }
        const [inserted] = await this.database
            .insert(schema_js_1.userPreferences)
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
exports.PreferenceService = PreferenceService;
