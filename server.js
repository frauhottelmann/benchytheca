// Starts the built app. Uploads may be large and slow, so two general limits of the server are
// lifted here. The app has its own ones, see src/hooks.server.ts and src/lib/server/library/add.ts.
import { subscribe, unsubscribe } from 'node:diagnostics_channel';

process.env.BODY_SIZE_LIMIT = 'Infinity';

// Node otherwise breaks off every request that takes longer than five minutes to arrive
const REQUEST_START = 'http.server.request.start';
const liftTimeout = ({ server }) => {
	server.requestTimeout = 0;
	unsubscribe(REQUEST_START, liftTimeout);
};
subscribe(REQUEST_START, liftTimeout);

await import('./build/index.js');
