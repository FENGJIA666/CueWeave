# CueWeave

When the lead calls out, who takes the lantern?

CueWeave gives a theater stage manager a casting call, the entrances it covers, and a handoff for the booth. In *The Glass Harbor*, first cover Jules Park knows the Lamplighter by heart. At 20:13, Jules also has a thunder sheet to play. The desk connects that single minute to the entire cover decision.

[Watch the narrated demo](https://fengjia666.github.io/CueWeave/) · [Read the project story](submission/devpost.md) · [English captions](submission/CueWeave-captions.srt)

## Open the desk

Use Node.js 20 or newer and npm on macOS or Linux (ARM64 or x64), or Windows x64. From the project directory, run the following commands.

```sh
npm ci
npm start
```

Open **[CueWeave at 127.0.0.1:43269](http://127.0.0.1:43269)**. The application runs on your computer. The first install downloads the native Relate engine. Every subsequent casting calculation runs locally. Setup requires zero accounts or API keys. Set the `PORT` environment variable to use a different local port. Stop the desk with Ctrl+C.

## Try the casting call

1. Read the call for **Tess Rowan**. Mira Vale's Lamplighter track touches three entrances. First cover Jules has a booth assignment from 20:13 to 20:15, overlapping **Q12 Lantern Rise** from 20:12 to 20:14.
2. Transfer **Thunder Sheet** to its trained relief operator, **Ivo Reed**. The desk now calls **Jules Park**, the first rehearsed cover, for all three entrances.
3. Choose **Handoff** and use **Copy handoff** or **Print sheet**. The handoff names the performer and booth operator, then lists every affected cue with its time and location. Restore the original booth operator to bring Tess's call back.
4. With Jules at the booth, open **Adjust duty time**, enter **20:14** and choose **Apply time**. As Lantern Rise ends, the booth assignment begins. Jules now covers the role and plays the sheet. Try **20:27** to see the overlap move to Q18 Bell Crossing and the call return to Tess.

## Follow one decision through Relate

The show lives in one editable [Cypher prompt book](engine/show.cypher). At startup the server opens a native, in-memory Relate database and loads the show. These relationships connect the casting decision to the running order.

```text
The Glass Harbor ──CALLED_OUT──▶ Mira Vale ──CAST_AS──▶ Lamplighter
Jules Park ──COVERS (rank 1)─────────────────────────▶ Lamplighter
Tess Rowan ──COVERS (rank 2)─────────────────────────▶ Lamplighter
Lamplighter ──ENTERS_ON──▶ Q12 Lantern Rise
Jules Park ──ASSIGNED_TO──▶ Thunder Sheet ◀──TRAINED_FOR── Ivo Reed
```

For each request, the [decision engine](engine/plan.mjs) opens a transaction. A transfer checks training and availability, replaces the duty assignment, then runs the same cover query. Retiming a duty writes its start and end properties in the transaction and preserves its duration. The query follows the affected role to its entrances, excludes performers with overlapping duties, other entrances or a recorded callout, and selects the highest-priority eligible cover. If the cast needs a new plan, the handoff flags the role for the stage manager. The Bell Keeper's Q09 belongs to another role and stays on its own track. After reading the result, the desk rolls back the transaction so each open tab can explore a casting call independently.

Explore the [original decision](http://127.0.0.1:43269/api/plan), [booth transfer](http://127.0.0.1:43269/api/plan?booth=ivo) and [retimed cue](http://127.0.0.1:43269/api/plan?booth=jules&dutyStart=20:14) after starting the app. All responses include the exact Cypher statements, bound parameters, returned rows and plain-text handoff. In the transferred response, the mutation row names Jules, Ivo and Thunder Sheet.

## Inspect the saved Relate graph

The [single-file Relate store](data/glass-harbor.rl) contains the original *Glass Harbor* running order. The desk uses an in-memory copy of the show's data for casting experiments. The saved store gives judges a durable starting point they can query directly with the same embedded engine. After `npm ci`, run:

```sh
node scripts/inspect-store.mjs
```

The read-only query finds Jules Park on both **Q12 Lantern Rise** (20:12–20:14) and **Thunder Sheet** (20:13–20:15). Supply your own Cypher query to explore the store, or compare every node and directed relationship with the runtime prompt book:

```sh
node scripts/inspect-store.mjs "MATCH (p:Person)-[c:COVERS]->(r:Role) RETURN p.name AS cover, c.rank AS rank, r.name AS role ORDER BY rank"
node --test scripts/verify-store.test.mjs
```

## Change the prompt book

Copy `engine/show.cypher` to a new file such as `matinee.cypher`. Change **Thunder Sheet** from **20:13–20:15** to **20:14–20:16**, save the file and restart the desk with `CUEWEAVE_SHOW` set to its path. For example, on macOS or Linux:

```sh
CUEWEAVE_SHOW=./matinee.cypher npm start
```

On Windows PowerShell, set `$env:CUEWEAVE_SHOW = "./matinee.cypher"` before running `npm start`.

Read the original booth assignment again. **Jules now clears Q12 while keeping Thunder Sheet.** CueWeave treats a cue’s end as the first minute a performer is free. Use zero-padded 24-hour times within one performance day and keep each end later than its start. The rehearsal ranks, performer names, entrances and duties are editable. Keep the show, role and duty IDs referenced in the engine's `target` object, or update those three IDs to fit your fixture.

Run the graph checks with `npm test`. They exercise the transfer and restoration, the timing boundary, overlapping stage appearances, a callout affecting a cover, and booth training and availability.

## Project credits

CueWeave and its fictional prompt book were created for the Relate by Neo4j Hackathon. The runtime uses Node.js, its built-in HTTP server and the official [Relate 1.4.0 Node.js binding](https://relatedb.ai/docs/guides/embed/node/). Relate supplies the graph engine, parameterized Cypher queries and isolated transactions. OpenAI Codex assisted with implementation, test design, editing and demo production.
