/** Local helpers that run beside `ng serve`: the Jira proxy and the demo Jira. */
import type { Server } from 'node:http';
import { users } from './mock/data.ts';
import { createMockJira } from './mock/server.ts';
import { createProxy } from './proxy.ts';

function listen(server: Server, port: number, label: string): void {
  server.on('error', (error: NodeJS.ErrnoException) => {
    console.error(
      error.code === 'EADDRINUSE'
        ? `Port ${port} is in use. Is the app already running?`
        : error.message,
    );
    process.exit(1);
  });
  // Loopback only: nothing on the network can reach these.
  server.listen(port, '127.0.0.1', () => console.log(`${label}: http://127.0.0.1:${port}`));
}

listen(createProxy(), 4201, 'Jira proxy');
listen(createMockJira(), 8089, 'Demo Jira');

console.log('\nDemo users (token works alone, or with the email for Cloud-style sign in):');
console.table(users.map((u) => ({ name: u.displayName, email: u.emailAddress, token: u.token })));
