import { createServer } from 'node:http';

const server = createServer((request, response) => {
  response.setHeader('Content-Type', 'application/json; charset=utf-8');

  if (request.method === 'GET' && request.url === '/api/hello') {
    response.end(JSON.stringify({ message: 'Hello, world!' }));
    return;
  }

  response.writeHead(404);
  response.end(JSON.stringify({ error: 'Endpoint not found' }));
});

const port = Number(process.env.PORT || 3000);
server.listen(port, '0.0.0.0', () => {
  console.log(`Chronos API listening on port ${port}`);
});
