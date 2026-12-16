import { request } from 'node:http';

const action = process.argv[2];
if (!['backup', 'restore', 'status'].includes(action)) throw new Error('Use backup, restore, or status');
const req = request({ socketPath: '/tmp/chronos-maintenance.sock', path: `/${action}`, method: 'POST' }, (response) => {
  response.pipe(process.stdout);
  response.on('end', () => { process.stdout.write('\n'); if (response.statusCode !== 200) process.exitCode = 1; });
});
req.on('error', (err) => { console.error(err.message); process.exitCode = 1; });
req.end();
