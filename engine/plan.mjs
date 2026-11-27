import { readFileSync } from 'node:fs';
import { Database } from '@relate/relate';

const showFile = new URL('./show.cypher', import.meta.url);
const target = { showId: 'glass-harbor', roleId: 'lamplighter', dutyId: 'thunder' };

const incident = `MATCH (s:Show {id: $showId})-[:CALLED_OUT]->(absent:Person)-[:CAST_AS]->(role:Role {id: $roleId})
MATCH (s)-[:STAGES]->(role)`;

const cueQuery = `${incident}
MATCH (role)-[:ENTERS_ON]->(cue:Cue)
RETURN cue.id AS id, cue.name AS name, cue.start AS start, cue.end AS end, cue.location AS location
ORDER BY start, id`;

const coversQuery = `${incident}
MATCH (p:Person)-[cover:COVERS]->(role)
RETURN p.id AS id, p.name AS name, cover.rank AS rank,
       EXISTS { MATCH (s)-[:CALLED_OUT]->(p) } AS calledOut
ORDER BY rank, id`;

const conflictQuery = `${incident}
MATCH (p:Person)-[:COVERS]->(role)-[:ENTERS_ON]->(cue:Cue)
MATCH (p)-[:ASSIGNED_TO]->(duty:Duty)
WHERE duty.start < cue.end AND cue.start < duty.end
RETURN p.id AS personId, cue.id AS cueId, cue.name AS cueName,
       duty.name AS duty, duty.start AS start, duty.end AS end, 'duty' AS kind
UNION ALL
${incident}
MATCH (p:Person)-[:COVERS]->(role)-[:ENTERS_ON]->(cue:Cue)
MATCH (p)-[:CAST_AS]->(other:Role)<-[:STAGES]-(s)
MATCH (other)-[:ENTERS_ON]->(appearance:Cue)
WHERE other <> role AND appearance.start < cue.end AND cue.start < appearance.end
RETURN p.id AS personId, cue.id AS cueId, cue.name AS cueName,
       appearance.name AS duty, appearance.start AS start, appearance.end AS end, 'appearance' AS kind`;

const decisionQuery = `${incident}
MATCH (p:Person)-[cover:COVERS]->(role)
WHERE EXISTS { MATCH (role)-[:ENTERS_ON]->(:Cue) }
  AND NOT EXISTS { MATCH (s)-[:CALLED_OUT]->(p) }
  AND NOT EXISTS {
    MATCH (p)-[:ASSIGNED_TO]->(d:Duty), (role)-[:ENTERS_ON]->(c:Cue)
    WHERE d.start < c.end AND c.start < d.end
  }
  AND NOT EXISTS {
    MATCH (p)-[:CAST_AS]->(other:Role)<-[:STAGES]-(s)
    MATCH (other)-[:ENTERS_ON]->(appearance:Cue), (role)-[:ENTERS_ON]->(c:Cue)
    WHERE other <> role AND appearance.start < c.end AND c.start < appearance.end
  }
RETURN p.id AS id, p.name AS name, cover.rank AS rank
ORDER BY rank, id LIMIT 1`;

const boothQuery = `MATCH (p:Person)-[:ASSIGNED_TO]->(d:Duty {id: $dutyId})
RETURN p.id AS operatorId, p.name AS operator, d.name AS name, d.start AS start, d.end AS end`;

const moveDuty = `MATCH (d:Duty {id: $dutyId})
WITH d, d.start AS previousStart, d.end AS previousEnd
SET d.start = $dutyStart, d.end = $dutyEnd
RETURN d.name AS duty, previousStart, previousEnd, d.start AS start, d.end AS end`;

const boothAvailability = `NOT EXISTS { MATCH (:Show {id: $showId})-[:CALLED_OUT]->(next) }
  AND NOT EXISTS {
    MATCH (next)-[:ASSIGNED_TO]->(other:Duty)
    WHERE other <> d AND other.start < d.end AND d.start < other.end
  }
  AND NOT EXISTS {
    MATCH (:Show {id: $showId})-[:STAGES]->(part:Role)<-[:CAST_AS]-(next)
    MATCH (part)-[:ENTERS_ON]->(cue:Cue)
    WHERE cue.start < d.end AND d.start < cue.end
  }`;

const boothOptions = `MATCH (next:Person)-[:TRAINED_FOR]->(d:Duty {id: $dutyId})
WHERE ${boothAvailability}
RETURN next.id AS id, next.name AS name ORDER BY name, id`;

const dutyTransfer = `MATCH (prior:Person)-[assignment:ASSIGNED_TO]->(d:Duty {id: $dutyId})
MATCH (next:Person {id: $booth})-[:TRAINED_FOR]->(d)
WHERE prior <> next AND ${boothAvailability}
DELETE assignment
CREATE (next)-[:ASSIGNED_TO]->(d)
RETURN prior.name AS from, next.name AS to, d.name AS duty`;

export class BoothTransferError extends Error {}

const clockTime = /^([01]\d|2[0-3]):[0-5]\d$/;

function minutes(time) {
  const [hour, minute] = time.split(':').map(Number);
  return hour * 60 + minute;
}

function shiftedEnd(start, original) {
  if (!clockTime.test(start)) throw new RangeError('Enter a start time from 00:00 to 23:59.');
  const end = minutes(start) + minutes(original.end) - minutes(original.start);
  if (end >= 24 * 60) throw new RangeError('Choose a time that finishes on the same performance day.');
  return [Math.floor(end / 60), end % 60].map(part => String(part).padStart(2, '0')).join(':');
}

function callSheet(plan) {
  const { show, role, absent, recommended, duty, boothOperator, cues } = plan;
  const casting = recommended
    ? `Call ${recommended.name} for ${role}, covering ${absent}.`
    : `Hold the ${role} call for the stage manager. No available cover clears every entrance.`;
  return [
    `${show} | Stage manager handoff`,
    casting,
    `Booth: ${boothOperator} on ${duty.name}, ${duty.start}–${duty.end}.`,
    ...cues.map(cue => `${cue.id} · ${cue.start}–${cue.end} · ${cue.name} · ${cue.location}`)
  ].join('\n');
}

export function createDesk(seed = readFileSync(showFile, 'utf8')) {
  const database = Database.open(':memory:');
  const connection = database.connect();
  connection.query(seed);
  return function plan(requestedBooth, dutyStart) {
    const params = { ...target };
    const queries = [];
    function read(name, cypher) {
      const { rows } = connection.query(cypher, params);
      queries.push({ name, cypher, rows });
      return rows;
    }

    // The synchronous native calls run in one transaction. Rolling it back gives
    // every browser tab an independent counterfactual against the same prompt book.
    connection.begin();
    try {
      const [production] = read('Trace the callout', `${incident}
RETURN s.title AS show, role.name AS role, absent.name AS absent`);
      if (!production) throw new Error('The prompt book needs a called-out lead assigned to the selected role.');

      const [scheduled] = connection.query(boothQuery, params).rows;
      if (!scheduled) throw new Error('The booth duty needs a scheduled operator.');
      if (dutyStart != null) {
        params.dutyStart = dutyStart;
        params.dutyEnd = shiftedEnd(dutyStart, scheduled);
        if (dutyStart !== scheduled.start) read('Move the booth cue', moveDuty);
      }
      const booth = requestedBooth ?? scheduled.operatorId;
      params.booth = booth;
      if (booth !== scheduled.operatorId && !connection.query('MATCH (p:Person {id: $booth}) RETURN p.id AS id', params).rows.length) {
        throw new RangeError('Choose a booth operator from the prompt book.');
      }
      const boothOperators = read('Find available booth operators', boothOptions);
      if (!boothOperators.some(person => person.id === booth)) {
        throw new BoothTransferError('Choose an available, trained booth operator whose schedule clears this duty.');
      }
      const transferTarget = boothOperators.find(person => person.id !== booth) ?? null;
      if (scheduled.operatorId !== booth) read('Transfer the booth duty', dutyTransfer);

      const [assignment] = read('Read the booth assignment', boothQuery);
      const { name, start, end, operator: boothOperator } = assignment;
      const cues = read('Trace the affected cues', cueQuery);
      const covers = read('Find rehearsed covers', coversQuery);
      const collisions = read('Find overlapping assignments', conflictQuery);
      const [recommended = null] = read('Call the first clear cover', decisionQuery);
      const candidates = covers.map(({ id, name, rank, calledOut }) => {
        const conflicts = collisions.filter(row => row.personId === id).map(({ personId, ...clash }) => clash);
        const clearCount = cues.length - new Set(conflicts.map(clash => clash.cueId)).size;
        const eligible = !calledOut && cues.length > 0 && conflicts.length === 0;
        const evidence = [
          `${name} → COVERS (rank ${rank}) → ${production.role}`,
          ...cues.map(cue => `${production.role} → ENTERS_ON → ${cue.id} ${cue.name}`),
          ...conflicts.map(c => `${name} → ${c.kind === 'appearance' ? 'CAST_AS → ENTERS_ON' : 'ASSIGNED_TO'} → ${c.duty} (${c.start}–${c.end}) overlaps ${c.cueId}`),
        ];
        if (calledOut) evidence.push(`${production.show} → CALLED_OUT → ${name}`);
        return { id, name, rank, eligible, calledOut, clearCount, conflicts, evidence };
      });

      const result = {
        ...production, booth, defaultBooth: scheduled.operatorId, boothOperator, boothOperators, transferTarget, duty: { name, start, end, defaultStart: scheduled.start, defaultEnd: scheduled.end },
        cues, candidates, recommended, queries, parameters: params
      };
      return { ...result, handoff: callSheet(result) };
    } finally {
      connection.rollback();
    }
  };
}
