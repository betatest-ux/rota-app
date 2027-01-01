# My Shift Work Calendar

A free rota planner and shift tracker for people who work in UK residential care. Part of [SocialCareKit](https://socialcarekit.com).

- `PLAN.md`: what the app does and the order it is built in
- `docs/decisions/`: why things are the way they are
- `CLAUDE.md`: rules for Claude Code

## Run it

You need Node.js 22.16 or later.

```bash
npm install
npm run check                                     # every check that works offline
npx eas-cli@latest build --profile development    # a build for your phone (needs an Expo account)
npx expo start                                    # then open the build and connect
```

Expo Go cannot run this app, because it uses widgets and other native code.
