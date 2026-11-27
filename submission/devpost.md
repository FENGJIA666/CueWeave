# CueWeave

**A casting desk for the minutes before curtain. Follow three stage cues through a Relate graph and see who can take every entrance.**

## Inspiration

Picture the stage manager of *The Glass Harbor* with a headset on and the house about to open. Mira Vale, tonight’s Lamplighter, has called out. Jules Park knows the role. So does Tess Rowan. The question that matters is a little more exacting. Who can make every entrance **and** keep the thunder on time?

## What it does

CueWeave turns a cast change into a call the stage manager can explain over a headset. Open the desk and Tess gets the call for **Lantern Rise**, **Bell Crossing**, and **Harbor Lights**. The clue is hiding in the first entrance. Lantern Rise runs from 20:12 to 20:14. Jules, the first cover, is on the thunder sheet from 20:13 to 20:15. For one minute, the same performer is needed in two places.

Give the thunder sheet to Ivo Reed. Jules moves into the role, with all three cues covered in their original slots. There’s a second way to make the call work. Keep Jules on thunder and move the duty to 20:14, the moment Lantern Rise ends. Jules can cover all three entrances that way, too. Copy the revised call sheet and the crew has the cue numbers, stage locations, and booth assignment together.

## How we built it

We modeled the cast, the Lamplighter’s entrances, cover order, and backstage duties as connected records in Relate by Neo4j. The desk follows the connections from the absent performer to the role and its cues. It checks each cover’s duties against those cue windows and selects the highest-priority available cover. The query log opens the Cypher and its returned rows so a judge can follow the same path from Mira to the three entrances. Reassigning the thunder sheet changes the relationship that drives the answer.

## What we’re proud of

**The audience sees a lantern rise. CueWeave shows the teamwork behind it.** A one-minute overlap gives Tess the call. One backstage handoff gives Jules a clear path to the stage. The stage manager can point to the exact cue, person, and duty behind either choice.

## Built with

Relate by Neo4j, JavaScript, Node.js, HTML and CSS. OpenAI Codex assisted with design, implementation, tests, and editorial production. Playwright captured the running app for the video. Pillow and FFmpeg handled framing, captions, and editing. Piper’s en_US-ljspeech-medium voice narrated the original script locally. The fictional play, cast, duties, and cue sheet were created for this entry.

Bryce Beattie trained the narration voice on the public-domain LJ Speech dataset. [Piper model card](https://huggingface.co/rhasspy/piper-voices/blob/main/en/en_US/ljspeech/medium/MODEL_CARD).
