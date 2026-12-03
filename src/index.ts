import type { Core } from '@strapi/strapi';
import fs from 'fs';
import { initializeApp, cert } from 'firebase-admin/app';
import { getMessaging } from 'firebase-admin/messaging';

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
                    try {
                        await getMessaging().send({
                            topic: 'posts',
                            notification: {
                                title: 'Nueva publicación',
                                body: post.title ?? '',
                            },
                            apns: {
                                payload: { aps: { sound: 'default' } },
                            },
                            data: {
                                title: 'Nueva publicación',
                                body: post.title ?? '',
                                postId: String(post.documentId)
                            },
                        });
                        strapi.log.info(`Notificacion enviada para post "${post.title}"`);
                    } catch (err: any) {
                        strapi.log.error(`Envio de notificacion fallo: ${err.message}`);
                    }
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
