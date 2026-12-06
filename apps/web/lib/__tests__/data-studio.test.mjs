import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DATA_TOOL_SPECS,
  parseDelimited,
  serializeDelimited,
  profileCsvColumns,
  cleanCsvData,
  splitColumnByDelimiter,
  mergeColumnsWithSeparator,
  sortAndFilterCsv,
  csvToJsonRecords,
  jsonRecordsToCsv,
  generateSqlFromTable,
  jsonToSqlStatements,
  validateJsonWithPosition,
  formatJsonPretty,
  minifyJson,
  sortJsonKeysDeep,
  flattenJsonObject,
  unflattenJsonObject,
  diffJsonDocuments,
  inferJsonSchema,
  jsonToTypeScriptInterfaces,
  queryJsonPath,
  jsonToYaml,
  yamlToJson,
  computeDescriptiveStats,
  generateMockDataset,
} from '../data/data-engine.ts';

test('data-engine: all 38 Data tools have unique slugs and metadata', () => {
  assert.equal(DATA_TOOL_SPECS.length, 38);
  const slugs = new Set(DATA_TOOL_SPECS.map((s) => s.slug));
  assert.equal(slugs.size, 38);
});

test('CSV engine: RFC4180 parse, profiling, cleaning, split/merge, sort/filter & SQL', () => {
  const raw = 'name,score,email\r\n"Doe, Jane",95,jane@example.com\r\n"Smith, Bob",42,bob@example.com\r\n"Doe, Jane",95,jane@example.com\r\n';
  const parsed = parseDelimited(raw);
  assert.deepEqual(parsed.headers, ['name', 'score', 'email']);
  assert.equal(parsed.lineEnding, 'CRLF');
  assert.equal(parsed.rows.length, 3);
  assert.equal(parsed.issues.length, 0);

  const cleaned = cleanCsvData(parsed.headers, parsed.rows, { deduplicate: true, trimCells: true });
  assert.equal(cleaned.removedDuplicates, 1);
  assert.equal(cleaned.rows.length, 2);

  const profiles = profileCsvColumns(cleaned.headers, cleaned.rows);
  assert.equal(profiles[1].inferredType, 'number');
  assert.equal(profiles[2].inferredType, 'email');
  assert.equal(profiles[1].numeric?.max, 95);

  const split = splitColumnByDelimiter(cleaned.headers, cleaned.rows, 0, ',', 2);
  assert.equal(split.headers.length, 4);
  const merged = mergeColumnsWithSeparator(split.headers, split.rows, [0, 1], 'full_name', ' | ');
  assert.ok(merged.headers.includes('full_name'));

  const sorted = sortAndFilterCsv(cleaned.headers, cleaned.rows, { sortColumn: 1, sortDirection: 'asc' });
  assert.equal(sorted[0][1], '42');

  const csvOut = serializeDelimited(cleaned.headers, sorted, ',');
  const jsonRecords = csvToJsonRecords(csvOut);
  assert.equal(jsonRecords[0].score, 42);

  const sql = generateSqlFromTable(cleaned.headers, cleaned.rows, {
    tableName: 'learners',
    dialect: 'postgres',
    includeCreateTable: true,
  });
  assert.ok(sql.includes('CREATE TABLE "learners"'));
  assert.ok(sql.includes('INSERT INTO "learners"'));
});

test('JSON engine: validation, sort-keys, flatten/unflatten, diff, schema, JSONPath & TS', () => {
  const bad = '{"a": 1, }';
  const res = validateJsonWithPosition(bad);
  assert.equal(res.valid, false);
  assert.ok((res.line ?? 0) >= 1);

  const sample = {
    b: 2,
    a: { email: 'ops@muxaro.app', items: [{ id: 1, price: 12 }, { id: 2, price: 40 }] },
  };
  const pretty = formatJsonPretty(JSON.stringify(sample), 2);
  const mini = minifyJson(pretty);
  assert.ok(mini.minifiedBytes < mini.originalBytes);

  const sorted = sortJsonKeysDeep(sample);
  assert.deepEqual(Object.keys(sorted), ['a', 'b']);

  const flat = flattenJsonObject({ user: { name: 'Maya', tags: ['pro', 'local'] } });
  assert.equal(flat['user.name'], 'Maya');
  assert.equal(flat['user.tags.1'], 'local');
  const unflat = unflattenJsonObject(flat);
  assert.deepEqual(unflat.user.tags, ['pro', 'local']);

  const diffs = diffJsonDocuments({ x: 1, y: 2 }, { y: 2, x: 9, z: 3 });
  assert.equal(diffs.length, 2);

  const schema = inferJsonSchema(sample, 'OrderPayload');
  assert.ok('a' in schema.properties);

  const q = queryJsonPath(sample, '$.a.items[?(@.price > 20)].id');
  assert.deepEqual(q.values, [2]);

  const ts = jsonToTypeScriptInterfaces(sample, 'Order');
  assert.ok(ts.includes('export interface Order'));

  const sql = jsonToSqlStatements([{ id: 1, ok: true }], { tableName: 'events', dialect: 'mysql' });
  assert.ok(sql.includes('INSERT INTO `events`'));

  const csvBack = jsonRecordsToCsv([{ id: 1, nested: { tier: 'pro' } }]);
  assert.ok(csvBack.includes('nested.tier'));
});

test('YAML ⇄ JSON roundtrip, Statistics, and Mock Data generator', () => {
  const input = { service: 'muxaro', port: 3000, local: true, tags: ['pdf', 'data'], meta: { region: 'edge' } };
  const yaml = jsonToYaml(input);
  const back = yamlToJson(yaml);
  assert.equal(back.service, 'muxaro');
  assert.equal(back.port, 3000);
  assert.equal(back.local, true);
  assert.deepEqual(back.tags, ['pdf', 'data']);
  assert.equal(back.meta.region, 'edge');

  const stats = computeDescriptiveStats([10, 12, 12, 13, 15, 18, 90]);
  assert.equal(stats.count, 7);
  assert.deepEqual(stats.modes, [12]);
  assert.ok(stats.outliers.includes(90));
  assert.ok(stats.stdDevSample > 25);

  const mock = generateMockDataset('users', 5);
  assert.equal(mock.records.length, 5);
  assert.ok(mock.csv.includes('email'));
  assert.ok(mock.sql.includes('CREATE TABLE'));
});
