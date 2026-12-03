import { factories } from '@strapi/strapi';

export const LIKE_TARGETS = {
    post: 'api::post.post',
    event: 'api::event.event',
} as const;

export type LikeTarget = keyof typeof LIKE_TARGETS;

export const isLikeTarget = (value: unknown): value is LikeTarget =>
    typeof value === 'string' && Object.hasOwn(LIKE_TARGETS, value);

export default factories.createCoreService('api::like.like', ({ strapi }) => {
    const countByTarget = async (targetType: LikeTarget, targetIds: string[]) => {
        const counts = new Map<string, number>();
        if (targetIds.length === 0) return counts;

        const rows: Array<{ target_id: string; total: number | string }> = await strapi.db
            .connection('likes')
            .select('target_id')
            .count({ total: '*' })
            .where('target_type', targetType)
            .whereIn('target_id', targetIds)
            .groupBy('target_id');

        for (const row of rows) {
            counts.set(row.target_id, Number(row.total));
        }
        return counts;
    };

    const withLikesCount = async <T extends { documentId?: string }>(targetType: LikeTarget, items: T[]) => {
        const ids = items.map((item) => item.documentId).filter((id): id is string => Boolean(id));
        const counts = await countByTarget(targetType, ids);
        return items.map((item) => ({
            ...item,
            likesCount: (item.documentId && counts.get(item.documentId)) || 0,
        }));
    };

    const syncLikesField = async (targetType: LikeTarget, documentId?: string) => {
        const knex = strapi.db.connection;
        const table = strapi.db.metadata.get(LIKE_TARGETS[targetType]).tableName;

        const query = knex(table).update({
            likes: knex('likes as l')
                .count('*')
                .where('l.target_type', targetType)
                .whereRaw('?? = ??', ['l.target_id', `${table}.document_id`]),
        });
        if (documentId) {
            query.where('document_id', documentId);
        }
        await query;
    };

    return { countByTarget, withLikesCount, syncLikesField };
});
