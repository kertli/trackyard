# Trackyard

A fast Jira web client built with Angular 22 and Angular Material, with light and dark themes.
The look is its own: dense tables and panels in the spirit of self-hosted issue trackers.

## Run it

Needs Node.js 22.22.3+, 24.15+ or 26+.

```bash
npm install
npm start
```

This opens <http://localhost:4200> and runs three things: the app, a small local proxy and a
demo Jira. Stop all of them with `Ctrl+C`.

## Try the demo

On the sign-in screen, pick a user under **Use the demo**:

- **Self-hosted** signs in with a personal access token.
- **Cloud** signs in with email and token, the way Jira Cloud does.

| User        | Email             | Token        |
| ----------- | ----------------- | ------------ |
| Mara Ilves  | `mara@demo.test`  | `demo-mara`  |
| Tomas Berg  | `tomas@demo.test` | `demo-tomas` |
| Priya Nair  | `priya@demo.test` | `demo-priya` |
| Jonas Weber | `jonas@demo.test` | `demo-jonas` |
| Elena Costa | `elena@demo.test` | `demo-elena` |
| Sam Okafor  | `sam@demo.test`   | `demo-sam`   |

The demo Jira is at `http://127.0.0.1:8089`. Data lives in memory and resets on restart. Set the
`SEED` environment variable for a different set.

## Use your own Jira

| Jira        | Address                           | Email     | API token               |
| ----------- | --------------------------------- | --------- | ----------------------- |
| Cloud       | `https://your-team.atlassian.net` | Yours     | From your account page  |
| Self-hosted | Your server's address             | Leave out | A personal access token |

Logged time comes from Jira's work logs, which include time entered through Tempo. No Tempo token
is needed.

## API calls and caching

Nothing polls: requests are only made when you open a screen or change something.

- Responses are reused for 5 minutes (10 for projects, boards and people). Press `r` to refetch.
- The work log arrives with the issue. Only issues with more than 20 entries need a second request,
  repeated only after the issue has been updated.
- Watchers' names and assignable people are fetched when you ask for them.

The footer counts the requests made since the page was opened.

## Security

- Browsers cannot call Jira directly (CORS), so requests go through `server/proxy.ts`. It listens
  only on this computer and rejects requests from other websites.
- Your token is kept until the tab closes. With **Remember me** it is stored unencrypted in the
  browser's local storage, along with cached Jira data. Signing out removes both.
- For a server with a private certificate authority, set `NODE_EXTRA_CA_CERTS` before starting.

This setup is for running on your own computer. Do not expose it to a network.

## Development

| Command            | Does                                      |
| ------------------ | ----------------------------------------- |
| `npm test`         | Unit tests (Vitest)                       |
| `npm run lint`     | ESLint, server type check, Prettier check |
| `npm run lint:fix` | Fixes what can be fixed automatically     |
| `npm run build`    | Production build                          |

## Limits

- Tested against the demo Jira only, not yet against a real Jira.
- The demo understands a subset of JQL. A real Jira understands all of it.
- Images inside descriptions and comments are not shown. Download them from Attachments.
- Tempo-only details, such as billable time and accounts, are not shown.
