export { NotificationOutbox } from './NotificationOutbox';

export default {
  fetch(): Response {
    return new Response('Not found.', { status: 404 });
  },
};
