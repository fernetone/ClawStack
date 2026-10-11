const http = require('node:http');
const os = require('node:os');

function detectWslHost() {
  for (const [name, addresses] of Object.entries(os.networkInterfaces())) {
    if (!name.toLowerCase().includes('wsl')) continue;
    const ipv4 = (addresses || []).find((address) => address.family === 'IPv4' && !address.internal);
    if (ipv4?.address) return ipv4.address;
  }
  return null;
}

const listenHost = process.env.WSL_PROXY_HOST || detectWslHost();
if (!listenHost) {
  throw new Error('WSL network adapter IPv4 address was not found.');
}
const listenPort = Number(process.env.WSL_PROXY_PORT || 11435);
const targetHost = '127.0.0.1';
const targetPort = 11434;
const numCtx = Number(process.env.OLLAMA_NUM_CTX || 16384);
const maxBodyBytes = 20 * 1024 * 1024;

function forwardBuffered(req, res) {
  const chunks = [];
  let size = 0;

  req.on('data', (chunk) => {
    size += chunk.length;
    if (size > maxBodyBytes) {
      res.writeHead(413, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: 'request_too_large' }));
      req.destroy();
      return;
    }
    chunks.push(chunk);
  });

  req.on('end', () => {
    if (res.writableEnded) return;

    const raw = Buffer.concat(chunks);
    let body = raw;

    try {
      const parsed = JSON.parse(raw.toString('utf8'));
      parsed.options = { ...(parsed.options || {}), num_ctx: Math.max(Number(parsed.options?.num_ctx || 0), numCtx) };
      body = Buffer.from(JSON.stringify(parsed), 'utf8');
    } catch {
      // If the payload is not JSON, pass it through unchanged.
    }

    const headers = {
      ...req.headers,
      host: `${targetHost}:${targetPort}`,
      'content-length': String(body.length),
    };
    delete headers['transfer-encoding'];

    const upstream = http.request({
      host: targetHost,
      port: targetPort,
      method: req.method,
      path: req.url,
      headers,
    }, (upstreamRes) => {
      res.writeHead(upstreamRes.statusCode || 502, upstreamRes.headers);
      upstreamRes.pipe(res);
    });

    upstream.on('error', (err) => {
      if (!res.headersSent) res.writeHead(502, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: 'ollama_proxy_upstream_error', detail: err.message }));
    });

    upstream.end(body);
  });
}

const server = http.createServer((req, res) => {
  const shouldInjectContext =
    req.method === 'POST' &&
    (req.url?.startsWith('/api/chat') || req.url?.startsWith('/api/generate'));

  if (shouldInjectContext) {
    forwardBuffered(req, res);
    return;
  }

  const headers = { ...req.headers, host: `${targetHost}:${targetPort}` };
  const upstream = http.request({
    host: targetHost,
    port: targetPort,
    method: req.method,
    path: req.url,
    headers,
  }, (upstreamRes) => {
    res.writeHead(upstreamRes.statusCode || 502, upstreamRes.headers);
    upstreamRes.pipe(res);
  });

  upstream.on('error', (err) => {
    if (!res.headersSent) res.writeHead(502, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: 'ollama_proxy_upstream_error', detail: err.message }));
  });

  req.pipe(upstream);
});

server.on('clientError', (_err, socket) => {
  socket.end('HTTP/1.1 400 Bad Request\r\n\r\n');
});

server.listen(listenPort, listenHost, () => {
  console.log(`Ollama WSL proxy listening on http://${listenHost}:${listenPort} -> http://${targetHost}:${targetPort}; num_ctx>=${numCtx}`);
});
