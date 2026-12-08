import type { IncomingMessage, ServerResponse } from 'node:http';
import { context, createServer, getServerPort } from '@devvit/server';
import { reddit } from '@devvit/reddit';

function sendJson(res: ServerResponse, statusCode: number, body: Record<string, unknown>): void {
  const payload = JSON.stringify(body);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(payload),
  });
  res.end(payload);
}

async function createGamePost() {
  const { subredditName } = context;
  if (!subredditName) {
    throw new Error('subredditName is required in Devvit context');
  }

  return reddit.submitCustomPost({
    subredditName,
    title: 'Daily Boss Blitz — Can You Defeat Today\'s Boss?',
    entry: 'default',
  });
}

const server = createServer(async (req: IncomingMessage, res: ServerResponse) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const { pathname } = url;

  try {
    if (req.method === 'POST' && pathname === '/internal/triggers/on-app-install') {
      const post = await createGamePost();
      sendJson(res, 200, {
        status: 'success',
        message: `Post created in r/${context.subredditName} with id ${post.id}`,
      });
      return;
    }

    if (req.method === 'POST' && pathname === '/internal/menu/post-create') {
      const post = await createGamePost();
      sendJson(res, 200, {
        navigateTo: post.url,
      });
      return;
    }

    if (req.method === 'GET' && pathname === '/api/health') {
      sendJson(res, 200, { ok: true, app: 'daily-boss-blitz' });
      return;
    }

    sendJson(res, 404, { status: 'error', message: `Not found: ${req.method} ${pathname}` });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    console.error(`[devvit-server] ${req.method} ${pathname} failed:`, error);
    sendJson(res, 500, {
      status: 'error',
      showToast: `Failed to create Daily Boss Blitz post: ${message}`,
      message,
    });
  }
});

const port = getServerPort();
server.listen(port);
