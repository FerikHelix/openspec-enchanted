import { readFile } from 'node:fs/promises';
import http from 'node:http';
import { addNote, deleteNote, listNotes } from './notes.mjs';

const pages = {
  '/': ['index.html', 'text/html'],
  '/page.js': ['page.js', 'text/javascript'],
  '/filter.js': ['filter.js', 'text/javascript'],
};

// Stands in for the company login, which sets this header.
const userOf = (request) => ({ role: request.headers['x-role'] ?? 'viewer' });

async function bodyOf(request) {
  let body = '';
  for await (const chunk of request) body += chunk;
  return JSON.parse(body);
}

const server = http.createServer(async (request, response) => {
  const send = (status, body) =>
    response.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body));
  try {
    const user = userOf(request);
    const { method, url } = request;
    if (method === 'GET' && pages[url]) {
      const [file, type] = pages[url];
      const content = await readFile(new URL(`../public/${file}`, import.meta.url));
      return response.writeHead(200, { 'content-type': type }).end(content);
    }
    if (method === 'GET' && url === '/notes') return send(200, listNotes(user));
    if (method === 'POST' && url === '/notes') {
      return send(201, addNote(user, (await bodyOf(request)).text));
    }
    if (method === 'DELETE' && url.startsWith('/notes/')) {
      return send(200, { deleted: deleteNote(user, Number(url.slice('/notes/'.length))) });
    }
    send(404, { error: 'not found' });
  } catch (error) {
    send(error.message === 'forbidden' ? 403 : 400, { error: error.message });
  }
});

server.listen(3000);
