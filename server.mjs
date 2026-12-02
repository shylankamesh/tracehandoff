import { pathToFileURL } from 'node:url';
import { createServer } from './src/server.mjs';
export { clientLimiter, createServer } from './src/server.mjs';

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT || 4173);
  const bind = process.env.BIND_HOST || '127.0.0.1';
  createServer().listen(port, bind, () => console.log('Tracehandoff at http://' + bind + ':' + port));
}
