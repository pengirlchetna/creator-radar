# Creator Radar

**Live app: [oghub.runable.tech](https://oghub.runable.tech)** · open to anyone, no sign-up.

Creator Radar tracks creators on **X, Instagram and YouTube** and shows what is working for them right now:

- **Creators** – a leaderboard of tracked accounts with followers or subscribers, best post, median views, engagement rate, top formats and the people who engage most.
- **Viral hooks** – the most viewed posts, reels and videos, filterable by time window, topic, format and creator size. On YouTube every video gets an **outlier score** (views ÷ the channel's median), so ideas that won on their own merit stand out from channels that are simply big. One click copies the hook.
- **24h formats** – which post formats (demo, listicle, hot take, comparison…) are winning in the last day.
- **YouTube · AI for business & agencies** – 18 channels teaching AI to agencies and businesses (Liam Ottley, Nick Saraev, Nate Herk, Greg Isenberg, Matt Wolfe and more), plus a list of new channels that keep ranking in AI-for-business searches.
- **Refresh & topics** – the daily search topics, run history and data spend.

## Read-only for visitors

Anyone with the link can browse every page, filter, sort and copy hooks. **Nothing can be changed by visitors**:

- Every procedure that writes or spends data credits (add / remove / refresh a creator, daily fetch toggles, topics, "Refresh now") is an `ownerProcedure` that checks the signed-in Google account against `OWNER_EMAILS` on the server. Requests without an owner session get `401`/`403`, whether they come from the page or straight to the API.
- The page hides those controls and shows **View only**; the owner uses **Owner sign in** to get them back.
- No keys reach the browser: data, AI and database credentials live only in the server's `.env`, which is never committed.

See [`apps/web/src/lib/server/orpc.ts`](apps/web/src/lib/server/orpc.ts) for the guard and [`apps/web/src/lib/server/router.ts`](apps/web/src/lib/server/router.ts) for every procedure.

## Run your own copy

```sh
bun install
cp .env.example .env        # fill in your own keys
bun run dev                 # http://localhost:5173
bun run build && bun run start
```

Stack: SvelteKit + oRPC + TanStack Query, Turso (libSQL) via Drizzle, Better Auth with Google sign-in, Bun. A `Dockerfile` is included.

Made with [Runable](https://runable.com).
