import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { Database } from '@relate/relate';

test('the distribution store matches every node and directed relationship in the running show', () => {
  const stored = Database.open(fileURLToPath(new URL('../data/glass-harbor.rl', import.meta.url)), { readOnly: true }).connect();
  const live = Database.open(':memory:').connect();
  live.query(readFileSync(new URL('../engine/show.cypher', import.meta.url), 'utf8'));

  const nodes = `MATCH (n) RETURN labels(n) AS labels, properties(n) AS attributes ORDER BY n.id`;
  const edges = `MATCH (a)-[r]->(b)
    RETURN a.id AS startId, type(r) AS relationship, b.id AS endId, properties(r) AS attributes
    ORDER BY startId, relationship, endId`;
  assert.deepEqual(stored.query(nodes).rows, live.query(nodes).rows);
  assert.deepEqual(stored.query(edges).rows, live.query(edges).rows);
});
