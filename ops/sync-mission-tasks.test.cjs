const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const scriptPath = path.join(__dirname, 'sync-mission-tasks.cjs');
const agents = [
  { id: 'main', name: 'Claw' },
  { id: 'backend', name: 'Backend' },
  { id: 'conteudo', name: 'Conteúdo' },
];

test('CLI imports normalized Mission Control agent names as valid Claw3D IDs', async () => {
  const requests = [];
  const moduleFixture = { exports: {} };
  const requireFixture = Object.assign(id => require(id), { main: moduleFixture });
  const context = {
    module: moduleFixture,
    require: requireFixture,
    console: { log() {}, error(error) { throw error; } },
    process: { exit(code) { throw new Error(`unexpected exit ${code}`); } },
    fetch: async (url, options) => {
      if (url === 'http://localhost:3020/api/mission' && !options) {
        return { ok: true, status: 200, json: async () => ({ agents, tasks: [{
          id: 'task-1', title: 'Verificar API', status: 'doing', agent: 'Backend',
          project: 'ClawStack', priority: 'high', nextStep: 'Revisar evidência',
          updatedAt: '2026-10-22T10:00:00Z',
        }] }) };
      }
      assert.equal(url, 'http://localhost:3000/api/task-store');
      assert.equal(options.method, 'PUT');
      requests.push(JSON.parse(options.body));
      return { status: 200, ok: true, text: async () => '{}' };
    },
  };
  vm.runInNewContext(fs.readFileSync(scriptPath, 'utf8'), context, { filename: scriptPath });
  await new Promise(setImmediate);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].task.assignedAgentId, 'backend');
  assert.equal(requests[0].task.status, 'in_progress');
  assert.equal(requests[0].task.description, 'Projeto: ClawStack\nPróximo: Revisar evidência');
});

async function runCliWithHttpFixture(sourceStatus, taskStatuses) {
  const writes = [];
  const reports = [];
  const errors = [];
  const exits = [];
  const moduleFixture = { exports: {} };
  vm.runInNewContext(fs.readFileSync(scriptPath, 'utf8'), {
    module: moduleFixture, require: { main: moduleFixture },
    console: { log(value) { reports.push(JSON.parse(value)); }, error(error) { errors.push(String(error)); } },
    process: { exit(code) { exits.push(code); } },
    fetch: async (url, options) => {
      if (url === 'http://localhost:3020/api/mission' && !options) {
        return { ok: sourceStatus < 400, status: sourceStatus, json: async () => ({
          agents, tasks: taskStatuses.map((_, index) => ({ id: `task-${index}`, title: 'Fixture', agent: 'Backend' })),
        }) };
      }
      assert.equal(url, 'http://localhost:3000/api/task-store');
      assert.equal(options.method, 'PUT');
      const status = taskStatuses[writes.length];
      writes.push(JSON.parse(options.body));
      return { ok: status < 400, status, text: async () => JSON.stringify({ status }) };
    },
  }, { filename: scriptPath });
  await new Promise(setImmediate);
  return { writes, reports, errors, exits };
}

test('CLI rejects a failed Mission Control GET before writing any task', async () => {
  const result = await runCliWithHttpFixture(503, [200]);
  assert.equal(result.writes.length, 0);
  assert.deepEqual(result.exits, [1]);
  assert.match(result.errors[0], /503/);
});

test('CLI reports all task PUT outcomes and exits nonzero if a PUT fails', async () => {
  const result = await runCliWithHttpFixture(200, [500, 200]);
  assert.equal(result.writes.length, 2);
  assert.deepEqual(result.reports[0].map(item => ({ id: item.id, status: item.status, ok: item.ok })), [
    { id: 'task-0', status: 500, ok: false },
    { id: 'task-1', status: 200, ok: true },
  ]);
  assert.deepEqual(result.exits, [1]);
  assert.match(result.errors[0], /1.*task/i);
});

// Keep all script evaluation isolated: even a CLI-guard regression cannot reach live APIs.
const importedModule = { exports: {} };
vm.runInNewContext(fs.readFileSync(scriptPath, 'utf8'), {
  module: importedModule, require: { main: {} },
  fetch: async () => { throw new Error('unexpected API call during import'); },
  console: { error(error) { throw error; } },
  process: { exit(code) { throw new Error(`unexpected exit ${code}`); } },
}, { filename: scriptPath });
const { toSharedTask } = importedModule.exports;
const now = '2026-10-22T12:00:00Z';

for (const [name, assignment, expected] of [
  ['normalized Mission Control name', { agent: 'Backend' }, 'backend'],
  ['exact agent ID', { agentId: 'backend' }, 'backend'],
  ['legacy owner name', { ownerAgent: 'Backend' }, 'backend'],
  ['legacy owner ID', { ownerAgent: 'backend' }, 'backend'],
  ['trimmed case-insensitive name', { agent: '  BACKEND  ' }, 'backend'],
  ['Unicode-equivalent name', { agent: 'CONTEU\u0301DO' }, 'conteudo'],
  ['explicit ID priority', { agentId: 'main', ownerAgent: 'backend', agent: 'Backend' }, 'main'],
  ['explicit null assignment', { agentId: null, agent: 'Backend' }, null],
  ['explicit empty assignment', { ownerAgent: ' ', agent: 'Backend' }, null],
  ['missing assignment', {}, null],
  ['unknown name', { agent: 'OpenClaw' }, null],
  ['unknown authoritative ID', { agentId: 'removed-agent', agent: 'Backend' }, null],
  ['invalid assignment type', { agentId: 42, agent: 'Backend' }, null],
]) {
  test(`assignment resolves safely: ${name}`, () => {
    assert.equal(toSharedTask({ id: 'one', title: 'Tarefa', ...assignment }, agents, now).assignedAgentId, expected);
  });
}

test('ambiguous names remain unassigned while an exact ID takes precedence', () => {
  const ambiguous = [...agents, { id: 'other-backend', name: 'BACKEND' }];
  assert.equal(toSharedTask({ id: 'one', title: 'Tarefa', agent: 'Backend' }, ambiguous, now).assignedAgentId, null);
  assert.equal(toSharedTask({ id: 'two', title: 'Tarefa', agentId: 'backend' }, ambiguous, now).assignedAgentId, 'backend');
});

test('a missing or malformed roster never emits an unvalidated ID', () => {
  for (const roster of [undefined, null, {}, [null, { name: 'Backend' }]]) {
    assert.equal(toSharedTask({ id: 'one', title: 'Tarefa', agentId: 'backend' }, roster, now).assignedAgentId, null);
  }
});

test('task content and status conversion remain intact', () => {
  const source = {
    id: 7, title: 'Revisar release', status: 'doing', agent: 'Backend',
    project: 'ClawStack', nextStep: 'Checar API', lastEvidence: 'HTTP 200',
    priority: 'high', createdAt: '2026-10-20T10:00:00Z', updatedAt: '2026-10-21T11:00:00Z',
  };
  const before = structuredClone(source);
  assert.deepEqual(JSON.parse(JSON.stringify(toSharedTask(source, agents, now))), {
    id: '7', title: 'Revisar release',
    description: 'Projeto: ClawStack\nPróximo: Checar API\nEvidência: HTTP 200',
    status: 'in_progress', source: 'claw3d_manual', sourceEventId: null,
    assignedAgentId: 'backend', createdAt: '2026-10-20T10:00:00Z', updatedAt: '2026-10-21T11:00:00Z',
    playbookJobId: null, runId: null, channel: null, externalThreadId: null,
    lastActivityAt: '2026-10-21T11:00:00Z', notes: ['priority:high'], isArchived: false, isInferred: false,
  });
  assert.deepEqual(source, before);
});

test('importing the script causes no API calls', async () => {
  let calls = 0;
  vm.runInNewContext(fs.readFileSync(scriptPath, 'utf8'), {
    module: { exports: {} }, require: { main: {} },
    fetch: async () => { calls++; throw new Error('unexpected API call'); },
  }, { filename: scriptPath });
  await new Promise(setImmediate);
  assert.equal(calls, 0);
});
