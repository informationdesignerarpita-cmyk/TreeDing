# TreeDing — Come hang.

Phase 1: owners sign in with Google and get a tree with a share link; visitors
hang ornaments with a message, no account needed.

## Run it

```bash
npm install
npm run assets      # moves ./assets into ./public and lists anything missing
npm run dev         # then open http://localhost:3000
```

Needs a `.env.local` file (copy `.env.example`) with your Supabase URL and
publishable key. Database setup: paste `supabase/migrations/0001_phase1.sql`
into Supabase → SQL Editor → Run.

## Where things live

- `supabase/migrations/0001_phase1.sql` — tables, row-level security, functions
- `src/app/t/[code]/page.tsx` — the tree page (owner and visitor)
- `src/components/Room.tsx` — the three home screens
- `src/components/TreeStage.tsx` — the tree canvas (react-konva)
- `src/components/AddOrnamentFlow.tsx` — the add-ornament steps
- `src/lib/tree.ts` — shapes, colours, sizes, tree outline
