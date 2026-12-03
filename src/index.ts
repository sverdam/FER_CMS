import type { Core } from '@strapi/strapi';
import fs from 'fs';
import { initializeApp, cert } from 'firebase-admin/app';
import { getMessaging, type Message } from 'firebase-admin/messaging';
import { postTopics, type KnownSlugs } from './notifications/topics';

const POST_TITLE = 'Nueva publicación';

const knownSlugs = async (strapi: Core.Strapi): Promise<KnownSlugs> => {
    const [audiences, levels] = await Promise.all([
        strapi.documents('api::audience.audience').findMany({ status: 'published', fields: ['slug'] }),
        strapi.documents('api::level.level').findMany({ status: 'published', fields: ['slug'] }),
    ]);
    return {
        audiences: audiences.map((a: any) => a.slug).filter(Boolean),
        levels: levels.map((l: any) => l.slug).filter(Boolean),
    };
};

const postMessage = (topic: string, post: any): Message => ({
    topic,
    notification: {
        title: POST_TITLE,
        body: post.title ?? '',
    },
    apns: {
        payload: { aps: { sound: 'default' } },
    },
    data: {
        title: POST_TITLE,
        body: post.title ?? '',
        postId: String(post.documentId),
    },
});

const notifyPost = async (strapi: Core.Strapi, post: any) => {
    try {
        const full: any = await strapi.documents('api::post.post').findOne({
            documentId: post.documentId,
            status: 'published',
            populate: ['category', 'audiences', 'levels'],
        });

        const topics = postTopics(full ?? {}, await knownSlugs(strapi));
        if (topics.length === 0) {
            strapi.log.warn(`Post "${post.title}" sin categoria: no se envia notificacion`);
            return;
        }
        const response = await getMessaging().sendEach(topics.map((topic) => postMessage(topic, post)));

        response.responses.forEach((r, i) => {
            if (!r.success) {
                strapi.log.error(`Envio de notificacion a ${topics[i]} fallo: ${r.error?.message}`);
            }
        });
        strapi.log.info(`Notificacion enviada para post "${post.title}" a ${response.successCount}/${topics.length} temas`);
    } catch (err: any) {
        strapi.log.error(`Envio de notificacion fallo: ${err.message}`);
    }
};

const LIKE_PUBLIC_ACTIONS = ['api::like.like.count', 'api::like.like.like', 'api::like.like.unlike'];

const grantPublicPermissions = async (strapi: Core.Strapi, actions: string[]) => {
    const publicRole = await strapi.db
        .query('plugin::users-permissions.role')
        .findOne({ where: { type: 'public' } });
    if (!publicRole) {
        strapi.log.warn('Rol Public no encontrado: no se dieron permisos de likes');
        return;
    }

    for (const action of actions) {
        const exists = await strapi.db
            .query('plugin::users-permissions.permission')
            .findOne({ where: { action, role: publicRole.id } });
        if (!exists) {
            await strapi.db
                .query('plugin::users-permissions.permission')
                .create({ data: { action, role: publicRole.id } });
            strapi.log.info(`Permiso publico agregado: ${action}`);
        }
    }
};

const ensureLikeIndex = async (strapi: Core.Strapi) => {
    try {
        await strapi.db.connection.raw(
            'CREATE UNIQUE INDEX IF NOT EXISTS likes_target_device_unique ON likes (target_type, target_id, device_id)'
        );
    } catch (err: any) {
        strapi.log.error(`No se pudo crear el indice unico de likes: ${err.message}`);
    }
};

const LIKE_COUNTED_UIDS: string[] = ['api::post.post', 'api::event.event'];

const protectLikesField = (strapi: Core.Strapi) => {
    strapi.documents.use(async (context, next) => {
        const params: any = context.params;
        if (LIKE_COUNTED_UIDS.includes(context.uid) && params?.data && 'likes' in params.data) {
            const { likes, ...data } = params.data;
            params.data = data;
        }
        return next();
    });
};

const setupLikesField = async (strapi: Core.Strapi) => {
    const likeService: any = strapi.service('api::like.like');
    const contentTypes: any = strapi.plugin('content-manager').service('content-types');

    for (const [type, uid] of [['post', 'api::post.post'], ['event', 'api::event.event']] as const) {
        try {
            await likeService.syncLikesField(type);
        } catch (err: any) {
            strapi.log.error(`No se pudieron recalcular los likes de ${type}: ${err.message}`);
        }

        try {
            const contentType = strapi.contentType(uid);
            const config = await contentTypes.findConfiguration(contentType);
            const edit = config?.metadatas?.likes?.edit;
            if (!edit || edit.editable === false) continue;

            config.metadatas.likes.edit = {
                ...edit,
                label: 'Likes',
                description: 'Se actualiza solo con los likes de la app',
                editable: false,
            };
            config.metadatas.likes.list = { ...config.metadatas.likes.list, label: 'Likes' };
            const list: string[] = config.layouts?.list ?? [];
            const layouts = list.includes('likes') ? config.layouts : { ...config.layouts, list: [...list, 'likes'] };

            await contentTypes.updateConfiguration(contentType, { metadatas: config.metadatas, layouts });
            strapi.log.info(`Campo likes configurado como solo lectura en ${uid}`);
        } catch (err: any) {
            strapi.log.error(`No se pudo configurar el campo likes en el panel (${uid}): ${err.message}`);
        }
    }
};

export default {
    register({ strapi }: { strapi: Core.Strapi }) {
        protectLikesField(strapi);

        const keyPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH;
        if (!keyPath || !fs.existsSync(keyPath)) {
            strapi.log.warn('Llave de firebase no encontrada');
            return;
        }

        initializeApp({
            credential: cert(JSON.parse(fs.readFileSync(keyPath, 'utf8'))),
        });

        strapi.documents.use(async (context, next) => {
            const result: any = await next();

            if (context.uid === 'api::post.post' && context.action === 'publish') {
                const post = result?.entries?.[0];
                if (post) {
                    await notifyPost(strapi, post);
                }
            }
            return result;
        });
    },

    async bootstrap({ strapi }: { strapi: Core.Strapi }) {
        await ensureLikeIndex(strapi);
        await grantPublicPermissions(strapi, LIKE_PUBLIC_ACTIONS);
        await setupLikesField(strapi);
    },
};
