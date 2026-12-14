// SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import { parseArgs } from 'node:util';
import { compareRunSets, MIN_RUNS_PER_GROUP } from '@quent/query-analysis';
import { formatDuration, type EngineListResponse } from '@quent/utils';
import type { AskCommand } from './askCommand.types';
import { machineResult, serializeMachineOutput } from './machineOutput';
import {
  findQuerySource,
  formatQuerySourceHeading,
  ids,
  inputDatabaseRunIds,
  querySourceOptions,
  querySourceUsage,
  withQuerySources,
  type QuerySource,
  type QuerySourceRuntime,
} from './querySources';

const commandId = 'run-compare';
const usage = `Usage:
  pnpm ask run-compare --baseline RUN --candidate RUN [options]

Options:
  --baseline RUN|SOURCE:ENGINE
  --candidate RUN|SOURCE:ENGINE
                          Repeat each at least ${MIN_RUNS_PER_GROUP} times. A bare database run ID
                          opens that run and requires exactly one viewer and engine.
                          For a specific engine, use local:ENGINE or SOURCE:ENGINE;
                          register qualified database sources with --db-run.
${querySourceUsage}
  --json                  Emit versioned JSON; never prompt`;

type Selection = { databaseRunId: string } | { sourceId: string; engineId: string };

function parseSelection(value: string): Selection {
  const separator = value.indexOf(':');
  if (separator < 0) {
    return { databaseRunId: value };
  }
  const sourceId = value.slice(0, separator).trim();
  const engineId = value.slice(separator + 1).trim();
  if (!sourceId || !engineId) {
    throw new Error(`Invalid run "${value}"; expected a database run ID or SOURCE:ENGINE.`);
  }
  return { sourceId, engineId };
}

function resolveSource(sources: readonly QuerySource[], selection: Selection) {
  if ('sourceId' in selection) {
    const source = findQuerySource(sources, selection.sourceId);
    return { source, engineId: selection.engineId };
  }
  const { databaseRunId } = selection;
  const matches = sources.filter(source => source.databaseRunId === databaseRunId);
  if (matches.length === 1) {
    return { source: matches[0]!, engineId: undefined };
  }
  if (!matches.length) {
    throw new Error(
      `No viewer for database run "${databaseRunId}". In a session, register it with --db-run when starting the session.`
    );
  }
  throw new Error(
    `Database run "${databaseRunId}" has multiple viewers: ${matches.map(source => source.id).join(', ')}. Pass --db-run ${databaseRunId} and select SOURCE:ENGINE (see "pnpm ask engines").`
  );
}

type ResolvedRun = ReturnType<typeof resolveSource>;

function validateDistinctRuns(runs: readonly ResolvedRun[]) {
  const seen = new Set<string>();
  for (const { source, engineId } of runs) {
    const label = source.databaseRunId ?? `${source.id}:${engineId}`;
    if (seen.has(label)) {
      throw new Error(`Run "${label}" is selected more than once; each run can be used only once.`);
    }
    seen.add(label);
  }
}

const statusLabel = {
  'beyond-spread': 'Beyond spread',
  'within-spread': 'Within noise',
  'insufficient-samples': 'Insufficient samples',
};

function formatComparison(
  result: ReturnType<typeof compareRunSets>,
  baselineCount: number,
  candidateCount: number
): string {
  const duration = (seconds: number) => formatDuration(seconds * 1000);
  const summary = (value: (typeof result.rows)[number]['baseline'], count: number) =>
    value
      ? `${duration(value.median)} (${duration(value.min)} to ${duration(value.max)}; ${value.count}/${count} runs)`
      : `— (0/${count} runs)`;
  return [
    `Query duration comparison: ${baselineCount} baseline runs, ${candidateCount} candidate runs`,
    'Matching by query name; within noise means |median change| ≤ the wider min–max range width.',
    ...(result.unnamed || result.ambiguous
      ? [
          `Excluded ${result.unnamed} unnamed queries and ${result.ambiguous} duplicate names within a run.`,
        ]
      : []),
    ...(result.rows.length === 0 ? ['No named queries found.'] : []),
    ...result.rows.map(row => {
      const delta = row.delta === null ? '—' : `${row.delta > 0 ? '+' : ''}${duration(row.delta)}`;
      const percent =
        row.percent === null ? '' : ` (${row.percent > 0 ? '+' : ''}${row.percent.toFixed(1)}%)`;
      return `${row.name} | Baseline ${summary(row.baseline, baselineCount)} | Candidate ${summary(row.candidate, candidateCount)} | Change ${delta}${percent} | ${statusLabel[row.status]}`;
    }),
  ].join('\n');
}

export function createRunCompareCommand(runtime?: QuerySourceRuntime): AskCommand {
  return {
    id: commandId,
    explanation: 'Compares per-query elapsed time across sets of recorded runs.',
    usage,
    async run(args) {
      const { values } = parseArgs({
        args,
        options: {
          ...querySourceOptions,
          baseline: { type: 'string', multiple: true },
          candidate: { type: 'string', multiple: true },
          json: { type: 'boolean' },
        },
      });
      const baseline = ids(values.baseline).map(parseSelection);
      const candidate = ids(values.candidate).map(parseSelection);
      if (baseline.length < MIN_RUNS_PER_GROUP || candidate.length < MIN_RUNS_PER_GROUP) {
        throw new Error(
          `Pass at least ${MIN_RUNS_PER_GROUP} --baseline and ${MIN_RUNS_PER_GROUP} --candidate runs. See "pnpm ask run-compare --help".`
        );
      }
      const selections = [...baseline, ...candidate];
      if (
        new Set(selections.map(selection => JSON.stringify(selection))).size !== selections.length
      ) {
        throw new Error('Each run can be selected only once across --baseline and --candidate.');
      }
      const implicitRuns = selections.flatMap(selection =>
        'databaseRunId' in selection ? [selection.databaseRunId] : []
      );
      if (values.json && values.db && !ids(values['db-run']).length) {
        throw new Error('JSON mode requires explicit --db-run values instead of --db.');
      }

      await withQuerySources(
        values,
        inputDatabaseRunIds,
        async ({ sources }) => {
          const runs = selections.map(selection => resolveSource(sources, selection));
          validateDistinctRuns(runs);
          const catalogs = new Map<string, Promise<EngineListResponse>>();
          const loaded = await Promise.all(
            runs.map(async ({ source, engineId }) => {
              try {
                let catalog = catalogs.get(source.id);
                if (!catalog) {
                  catalog = source.api.fetchListEngines();
                  catalogs.set(source.id, catalog);
                }
                const { items } = await catalog;
                const engine = engineId
                  ? items.find(item => item.id === engineId)
                  : items.length === 1
                    ? items[0]
                    : undefined;
                if (!engine) {
                  if (!engineId && items.length > 1) {
                    throw new Error(
                      `Multiple engines; select SOURCE:ENGINE from ${items.map(item => `${source.id}:${item.id}`).join(', ')}.`
                    );
                  }
                  throw new Error(engineId ? `Unknown engine "${engineId}".` : 'No engines found.');
                }
                return {
                  run: {
                    sourceId: source.id,
                    sourceLabel: source.label,
                    databaseRunId: source.databaseRunId,
                    engineId: engine.id,
                    engineName: engine.instance_name,
                  },
                  queries: (await source.api.fetchListQueries(engine.id)).items,
                };
              } catch (error) {
                throw new Error(
                  `Unable to load ${formatQuerySourceHeading(source)}${engineId ? ` · ${engineId}` : ''}: ${error instanceof Error ? error.message : String(error)}`
                );
              }
            })
          );
          const baselineRuns = loaded.slice(0, baseline.length);
          const candidateRuns = loaded.slice(baseline.length);
          const result = compareRunSets(
            baselineRuns.map(run => run.queries),
            candidateRuns.map(run => run.queries)
          );
          process.stdout.write(
            values.json
              ? serializeMachineOutput(
                  machineResult(commandId, {
                    durationUnit: 'seconds',
                    baselineRuns: baselineRuns.map(item => item.run),
                    candidateRuns: candidateRuns.map(item => item.run),
                    ...result,
                  })
                )
              : `${formatComparison(result, baseline.length, candidate.length)}\n`
          );
        },
        runtime,
        implicitRuns
      );
    },
  };
}

export const runCompareCommand = createRunCompareCommand();
