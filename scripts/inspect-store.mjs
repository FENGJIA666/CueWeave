import { fileURLToPath } from 'node:url';
import { Database } from '@relate/relate';

const storePath = fileURLToPath(new URL('../data/glass-harbor.rl', import.meta.url));
const database = Database.open(storePath, { readOnly: true });
const query = process.argv[2] ?? `
  MATCH (:Show)-[:CALLED_OUT]->(:Person)-[:CAST_AS]->(role:Role)
  MATCH (p:Person)-[:COVERS]->(role)-[:ENTERS_ON]->(cue:Cue)
  MATCH (p)-[:ASSIGNED_TO]->(duty:Duty)
  WHERE duty.start < cue.end AND cue.start < duty.end
  RETURN p.name AS performer, cue.id AS cue, cue.name AS entrance,
         cue.start AS entranceStart, cue.end AS entranceEnd,
         duty.name AS duty, duty.start AS dutyStart, duty.end AS dutyEnd
  ORDER BY performer, entranceStart, dutyStart`;

console.log(JSON.stringify(database.connect().query(query).rows, null, 2));
