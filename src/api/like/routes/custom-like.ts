export default {
    routes: [
        { method: 'GET', path: '/likes/:type/:id', handler: 'like.count' },
        { method: 'POST', path: '/likes/:type/:id', handler: 'like.like' },
        { method: 'DELETE', path: '/likes/:type/:id', handler: 'like.unlike' },
    ],
};
