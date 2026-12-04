import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const host = process.env.HOST || '127.0.0.1';
const port = Number(process.env.PORT || 4173);
const pages = new Map([
  ['/', new URL('./index.html', import.meta.url)],
  ['/index.html', new URL('./index.html', import.meta.url)],
  ['/rust_run.html', new URL('./rust_run.html', import.meta.url)],
]);

const server = createServer(async (req, res) => {
  const page = pages.get((req.url || '/').split('?')[0]);
  if (!page) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
    return;
  }

  try {
    const data = await readFile(page);
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-cache',
    });
    res.end(data);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
  }
});

server.listen(port, host, () => {
  console.log(`RUST RUN: http://${host}:${port}`);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => server.close(() => process.exit(0)));
}
