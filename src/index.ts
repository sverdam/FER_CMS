import type { Core } from '@strapi/strapi';
import fs from 'fs';
import { initializeApp, cert } from 'firebase-admin/app';
import { getMessaging, type Message } from 'firebase-admin/messaging';
import { postTopics, type KnownSlugs } from './notifications/topics';

const POST_TITLE = 'Nueva publicación';

// Slugs of every published audience and level, for posts that leave them empty.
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

        // 'posts' is the old topic Android still listens to. Remove it once
        // Android subscribes to the per-category topics.
        const topics = ['posts', ...postTopics(full ?? {}, await knownSlugs(strapi))];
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

export default {
    register({ strapi }: { strapi: Core.Strapi }) {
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

    /**
     * An asynchronous bootstrap function that runs before
     * your application gets started.
     *
     * This gives you an opportunity to set up your data model,
     * run jobs, or perform some special logic.
     */
    bootstrap(/* { strapi }: { strapi: Core.Strapi } */) { },
};
