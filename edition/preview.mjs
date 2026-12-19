// Local preview of the generated site. No network dependency or user data.
import { createSystemServer } from '../systems/server.mjs';
import { access } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const publicRoot = resolve(import.meta.dirname,'../.runs/edition/site');
await access(join(publicRoot,'zh-hant/index.html'));
const server = createSystemServer({publicRoot,databasePath:':memory:'});
if (!await server.ready) throw Error('Preview database not available');
server.listen(4180,'127.0.0.1',()=>console.log('http://127.0.0.1:4180/zh-hant/'));
for (const signal of ['SIGINT','SIGTERM']) process.once(signal,()=>server.close());
