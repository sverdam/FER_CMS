import { factories } from '@strapi/strapi';
import { LIKE_TARGETS, isLikeTarget, type LikeTarget } from '../services/like';

const MAX_DEVICE_ID_LENGTH = 200;

type LikeParams = { type: LikeTarget; id: string; deviceId: string };

export default factories.createCoreController('api::like.like', ({ strapi }) => {
    const likes = () => strapi.documents('api::like.like');

    const readParams = (ctx: any): LikeParams | null => {
        const { type, id } = ctx.params;
        if (!isLikeTarget(type) || !id) return null;
        const deviceId = String(ctx.get('x-device-id') ?? '').trim().slice(0, MAX_DEVICE_ID_LENGTH);
        return { type, id, deviceId };
    };

    const findMine = ({ type, id, deviceId }: LikeParams) =>
        likes().findFirst({ filters: { targetType: type, targetId: id, deviceId } });

    const summary = async (params: LikeParams) => {
        const count = await likes().count({ filters: { targetType: params.type, targetId: params.id } });
        const likedByMe = params.deviceId ? Boolean(await findMine(params)) : false;
        return { count, likedByMe };
    };

    const syncLikesField = async ({ type, id }: LikeParams) => {
        try {
            await strapi.service('api::like.like').syncLikesField(type, id);
        } catch (err: any) {
            strapi.log.error(`No se pudo actualizar el campo likes de ${type} ${id}: ${err.message}`);
        }
    };

    const targetExists = async ({ type, id }: LikeParams) => {
        const target = await strapi.documents(LIKE_TARGETS[type]).findOne({
            documentId: id,
            status: 'published',
            fields: ['documentId'],
        });
        return Boolean(target);
    };

    return {
        async count(ctx: any) {
            const params = readParams(ctx);
            if (!params) return ctx.badRequest('El tipo debe ser "post" o "event"');
            ctx.body = await summary(params);
        },

        async like(ctx: any) {
            const params = readParams(ctx);
            if (!params) return ctx.badRequest('El tipo debe ser "post" o "event"');
            if (!params.deviceId) return ctx.badRequest('Falta el header x-device-id');
            if (!(await targetExists(params))) return ctx.notFound('No existe esa publicación o evento');

            if (!(await findMine(params))) {
                try {
                    await likes().create({
                        data: { targetType: params.type, targetId: params.id, deviceId: params.deviceId },
                    });
                } catch (err: any) {
                    if (!(await findMine(params))) throw err;
                }
                await syncLikesField(params);
            }
            ctx.body = await summary(params);
        },

        async unlike(ctx: any) {
            const params = readParams(ctx);
            if (!params) return ctx.badRequest('El tipo debe ser "post" o "event"');
            if (!params.deviceId) return ctx.badRequest('Falta el header x-device-id');

            const mine = await findMine(params);
            if (mine) {
                await likes().delete({ documentId: mine.documentId });
                await syncLikesField(params);
            }
            ctx.body = await summary(params);
        },
    };
});
