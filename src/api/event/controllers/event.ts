import { factories } from '@strapi/strapi';

export default factories.createCoreController('api::event.event', ({ strapi }) => ({
    async find(ctx) {
        const response: any = await super.find(ctx);
        if (Array.isArray(response?.data)) {
            response.data = await strapi.service('api::like.like').withLikesCount('event', response.data);
        }
        return response;
    },

    async findOne(ctx) {
        const response: any = await super.findOne(ctx);
        if (response?.data) {
            [response.data] = await strapi.service('api::like.like').withLikesCount('event', [response.data]);
        }
        return response;
    },
}));
