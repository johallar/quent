// SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { QuentOpenDbHandle } from './quentOpenDb';
import { withQuerySources, withReusableQuerySources } from './querySources';
import { createRunCompareCommand } from './runCompare';

const baseline = ['101', '102', '103'];
const candidate = ['104', '105', '106'];
const databaseIds = [...baseline, ...candidate];
const groupArgs = (group: 'baseline' | 'candidate', ...selections: string[]) =>
  selections.flatMap(selection => [`--${group}`, selection]);
const dbArgs = [...groupArgs('baseline', ...baseline), ...groupArgs('candidate', ...candidate)];

function mockDatabase(multipleViewers = false) {
  const handles: QuentOpenDbHandle[] = databaseIds.map(run => ({
    run,
    viewers: [
      { label: 'Main', apiBaseUrl: `http://run-${run}.test/api` },
      ...(multipleViewers && run === '101'
        ? [{ label: 'Other', apiBaseUrl: 'http://other.test/api' }]
        : []),
    ],
    stop: vi.fn(),
  }));
  const runtime = {
    launch: vi.fn(async (runs: readonly string[]) =>
      runs.map(run => handles.find(handle => handle.run === run)!)
    ),
    stop: vi.fn(async () => undefined),
  };
  return { handles, runtime };
}

function mockCatalogs(fail = false) {
  return vi.fn(async (input: string | URL) => {
    const url = new URL(input);
    const run = Number(url.hostname.match(/^run-(\d+)/u)?.[1]);
    const legacy = run === 102;
    if (url.pathname === '/api/engines') {
      const engines = Array.from({ length: url.hostname === 'local.test' ? 6 : 1 }, (_, i) => ({
        id: `engine-${i}`,
        instance_name: `Engine ${i}`,
      }));
      return Response.json(legacy ? engines : { items: engines });
    }
    if (url.pathname.endsWith('/query-groups') && legacy) {
      return Response.json([{ id: 'group' }]);
    }
    if (url.pathname.endsWith('/queries')) {
      const legacyPath = url.pathname.includes('/query_group/');
      if (legacy && !legacyPath) {
        return new Response(null, { status: 404 });
      }
      if (fail && run === 106) {
        return new Response(null, { status: 503 });
      }
      const queries = [
        {
          id: `${run}-q1`,
          instance_name: 'Q1',
          completed_s: [9, 10, 11, 10, 11, 12][run - 101] ?? 10,
        },
        { id: `${run}-q2`, instance_name: 'Q2', completed_s: run >= 104 ? 15 : 10 },
        { id: `${run}-q3`, instance_name: 'Q3', completed_s: run === 101 ? null : 10 },
      ];
      return Response.json(legacyPath ? queries : { items: queries });
    }
    throw new Error(`Unexpected request: ${url}`);
  });
}

describe('run-compare', () => {
  beforeEach(() => {
    vi.stubEnv('QUENT_API_BASE_URL', undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('opens six database runs, compares current and historical catalogs, and closes viewers', async () => {
    const { handles, runtime } = mockDatabase();
    const fetchMock = mockCatalogs();
    vi.stubGlobal('fetch', fetchMock);
    const stdout = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);

    await createRunCompareCommand(runtime).run([
      ...dbArgs,
      '--db-api-base-url',
      'https://benchmark.test',
      '--json',
    ]);

    expect(runtime.launch).toHaveBeenCalledOnce();
    expect(runtime.launch).toHaveBeenCalledWith(
      databaseIds,
      expect.objectContaining({ apiBaseUrl: 'https://benchmark.test', interactive: false })
    );
    expect(runtime.stop).toHaveBeenCalledWith(handles);
    expect(fetchMock).toHaveBeenCalledWith(
      'http://run-102.test/api/engines/engine-0/query_group/group/queries',
      expect.anything()
    );
    expect(stdout).toHaveBeenCalledOnce();
    expect(JSON.parse(String(stdout.mock.calls[0]![0]))).toMatchObject({
      command: 'run-compare',
      schemaVersion: 2,
      data: {
        durationUnit: 'seconds',
        baselineRuns: baseline.map(run => ({
          sourceId: run,
          databaseRunId: run,
          engineId: 'engine-0',
        })),
        candidateRuns: candidate.map(run => ({
          sourceId: run,
          databaseRunId: run,
          engineId: 'engine-0',
        })),
        rows: [
          { name: 'Q2', status: 'beyond-spread', delta: 5, percent: 50 },
          {
            name: 'Q1',
            baseline: { median: 10, min: 9, max: 11, count: 3 },
            candidate: { median: 11, min: 10, max: 12, count: 3 },
            status: 'within-spread',
            delta: 1,
          },
          { name: 'Q3', status: 'insufficient-samples', baseline: { count: 2 } },
        ],
      },
    });
  });

  it('compares local captures by engine ID and fetches the engine catalog only once', async () => {
    const { runtime } = mockDatabase();
    const fetchMock = mockCatalogs();
    vi.stubGlobal('fetch', fetchMock);
    const stdout = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);

    await createRunCompareCommand(runtime).run([
      '--api-base',
      'http://local.test/api',
      ...groupArgs('baseline', 'local:engine-0', 'local:engine-1', 'local:engine-2'),
      ...groupArgs('candidate', 'local:engine-3', 'local:engine-4', 'local:engine-5'),
    ]);

    expect(runtime.launch).not.toHaveBeenCalled();
    expect(
      fetchMock.mock.calls.filter(([url]) => String(url).includes('with_metadata'))
    ).toHaveLength(1);
    expect(stdout).toHaveBeenCalledWith(expect.stringContaining('Within noise'));
  });

  it('supports qualified database sources and reuses viewers in an active session', async () => {
    const { handles, runtime } = mockDatabase(true);
    vi.stubGlobal('fetch', mockCatalogs());
    const stdout = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    const command = createRunCompareCommand(runtime);

    await withReusableQuerySources(async () => {
      await withQuerySources(
        { 'db-run': databaseIds, json: true },
        vi.fn(),
        async () => {
          await expect(command.run([...dbArgs, '--json'])).rejects.toThrow('has multiple viewers');
          await expect(
            command.run([
              ...groupArgs('baseline', '101#main:engine-0', '101#other:engine-0', '103'),
              ...groupArgs('candidate', ...candidate),
              '--json',
            ])
          ).rejects.toThrow('Run "101" is selected more than once');
          await command.run([
            ...groupArgs('baseline', '101#main:engine-0', '102', '103'),
            ...groupArgs('candidate', ...candidate),
            '--json',
          ]);
          expect(runtime.stop).not.toHaveBeenCalled();
        },
        runtime
      );
    });

    expect(stdout).toHaveBeenCalledOnce();
    expect(stdout).toHaveBeenCalledWith(expect.stringContaining('101#main'));
    expect(runtime.launch).toHaveBeenCalledOnce();
    expect(runtime.stop).toHaveBeenCalledWith(handles);
  });

  it('reports failed catalog reads without emitting a partial comparison', async () => {
    const { handles, runtime } = mockDatabase();
    vi.stubGlobal('fetch', mockCatalogs(true));
    const stdout = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);

    await expect(createRunCompareCommand(runtime).run([...dbArgs, '--json'])).rejects.toThrow(
      'Unable to load db 106 [106]: API Error: 503'
    );
    expect(stdout).not.toHaveBeenCalled();
    expect(runtime.stop).toHaveBeenCalledWith(handles);
  });

  it('rejects too few or repeated runs before launching viewers', async () => {
    const { runtime } = mockDatabase();
    const command = createRunCompareCommand(runtime);

    await expect(command.run(['--baseline', '101', '--json'])).rejects.toThrow('Pass at least 3');
    await expect(
      command.run([
        ...groupArgs('baseline', ...baseline),
        ...groupArgs('candidate', '101', '105', '106'),
      ])
    ).rejects.toThrow('Each run can be selected only once');
    expect(runtime.launch).not.toHaveBeenCalled();
  });
});
