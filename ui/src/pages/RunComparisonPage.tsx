// SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import { useState } from 'react';
import { useQueries } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { queriesQueryOptions, useEngines } from '@quent/client';
import {
  Badge,
  Button,
  DataText,
  Input,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@quent/components';
import { compareRunSets, MIN_RUNS_PER_GROUP } from '@quent/query-analysis';
import { formatAttributeValue, formatDuration } from '@quent/utils';
import {
  attributeLabel,
  attributeValue,
  filterCatalogItems,
} from '@/components/query-selection/catalog';

const groups = { baseline: 'Baseline', candidate: 'Candidate' } as const;
type Group = keyof typeof groups;
type RunSets = Record<Group, string[]>;
type ComparisonRow = ReturnType<typeof compareRunSets>['rows'][number];

const seconds = (value: number) => formatDuration(value * 1000);

function DurationCell({ summary, total }: { summary: ComparisonRow['baseline']; total: number }) {
  return (
    <TableCell className="tabular-nums">
      <div className="font-medium">{summary ? seconds(summary.median) : '—'}</div>
      <div className="text-xs text-muted-foreground">
        {summary && `${seconds(summary.min)} – ${seconds(summary.max)} · `}
        {summary?.count ?? 0}/{total} runs
      </div>
    </TableCell>
  );
}

const statusLabel = {
  'beyond-spread': 'Beyond spread',
  'within-spread': 'Within noise',
  'insufficient-samples': 'Insufficient samples',
};

function ComparisonResults({ runs }: { runs: RunSets }) {
  const results = useQueries({
    queries: [...runs.baseline, ...runs.candidate].map(id => queriesQueryOptions(id)),
  });
  const errors = results.filter(result => result.isError);
  if (errors.length) {
    return (
      <div role="alert" className="space-y-2">
        <p>Could not load queries for {errors.length} of the selected runs.</p>
        <Button variant="outline" onClick={() => errors.forEach(result => void result.refetch())}>
          Retry
        </Button>
      </div>
    );
  }
  if (results.some(result => !result.data)) {
    return <p role="status">Loading query durations…</p>;
  }
  const samples = results.map(result => result.data?.items ?? []);
  const { rows, unnamed, ambiguous } = compareRunSets(
    samples.slice(0, runs.baseline.length),
    samples.slice(runs.baseline.length)
  );
  return (
    <section aria-labelledby="run-results-title" className="space-y-3">
      <div>
        <h2 id="run-results-title" className="text-lg font-semibold">
          Query duration comparison
        </h2>
        <p className="text-sm text-muted-foreground">
          Queries are matched by name. “Within noise” means the absolute median change is no larger
          than the wider group’s min–max range. This is a descriptive check, not a significance
          test.
        </p>
        {(unnamed > 0 || ambiguous > 0) && (
          <p className="text-sm text-muted-foreground">
            Excluded {unnamed} unnamed queries and {ambiguous} duplicate query names within a run.
          </p>
        )}
      </div>
      {rows.length === 0 ? (
        <p>No named queries were found in the selected runs.</p>
      ) : (
        <div className="rounded-md border">
          <Table aria-label="Query duration comparison" className="min-w-max">
            <TableHeader className="bg-muted/50">
              <TableRow>
                <TableHead>Query</TableHead>
                <TableHead>Baseline median / range</TableHead>
                <TableHead>Candidate median / range</TableHead>
                <TableHead>Median change</TableHead>
                <TableHead>Assessment</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map(row => (
                <TableRow key={row.name}>
                  <th scope="row" className="p-2 text-left">
                    <DataText>{row.name}</DataText>
                  </th>
                  <DurationCell summary={row.baseline} total={runs.baseline.length} />
                  <DurationCell summary={row.candidate} total={runs.candidate.length} />
                  <TableCell className="tabular-nums">
                    {row.delta == null ? '—' : `${row.delta > 0 ? '+' : ''}${seconds(row.delta)}`}
                    {row.percent != null && (
                      <div className="text-xs text-muted-foreground">
                        {row.percent > 0 ? '+' : ''}
                        {row.percent.toFixed(1)}%
                      </div>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge variant={row.status === 'beyond-spread' ? 'default' : 'outline'}>
                      {statusLabel[row.status]}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </section>
  );
}

export function RunComparisonPage() {
  const engines = useEngines();
  const [assignments, setAssignments] = useState(new Map<string, Group>());
  const [search, setSearch] = useState('');
  const [comparison, setComparison] = useState<RunSets | null>(null);
  const items = engines.data?.items ?? [];
  const visible = filterCatalogItems(items, search);
  const runs: RunSets = { baseline: [], candidate: [] };
  for (const engine of items) {
    const group = assignments.get(engine.id);
    if (group) {
      runs[group].push(engine.id);
    }
  }
  const ready =
    runs.baseline.length >= MIN_RUNS_PER_GROUP && runs.candidate.length >= MIN_RUNS_PER_GROUP;
  const groupBy = engines.data?.initial_group_by_attribute;

  function assign(id: string, group: Group) {
    setComparison(null);
    setAssignments(previous => {
      const next = new Map(previous);
      if (next.get(id) === group) {
        next.delete(id);
      } else {
        next.set(id, group);
      }
      return next;
    });
  }

  return (
    <div className="h-full overflow-auto">
      <div className="mx-auto w-full max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <header className="space-y-2">
          <Link to="/" className="text-sm text-muted-foreground hover:underline">
            ← Engines
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight">Compare runs</h1>
          <p className="text-sm text-muted-foreground">
            Assign at least {MIN_RUNS_PER_GROUP} recorded engines to each configuration. Each engine
            represents one run. Use interleaved runs of the same workload when available.
          </p>
        </header>
        {engines.isPending && <p role="status">Loading recorded engines…</p>}
        {engines.isError && (
          <div role="alert" className="space-y-2">
            <p>Could not load recorded engines.</p>
            <Button variant="outline" onClick={() => void engines.refetch()}>
              Retry
            </Button>
          </div>
        )}
        {engines.isSuccess && items.length === 0 && <p>No recorded engines are available.</p>}
        {engines.isSuccess && items.length > 0 && (
          <section aria-label="Assign runs" className="space-y-3">
            <Input
              aria-label="Search runs"
              placeholder="Search runs by name, ID, or attribute"
              value={search}
              onChange={event => setSearch(event.target.value)}
              className="max-w-sm"
            />
            <div className="max-h-72 overflow-auto rounded-md border">
              <Table aria-label="Recorded runs" className="min-w-max">
                <TableHeader className="bg-muted/50">
                  <TableRow>
                    <TableHead>Run</TableHead>
                    <TableHead>Started</TableHead>
                    <TableHead className="text-center">Baseline</TableHead>
                    <TableHead className="text-center">Candidate</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visible.map(engine => {
                    const name = engine.instance_name ?? engine.id;
                    const attribute = groupBy
                      ? attributeValue(engine.custom_attributes, groupBy)
                      : null;
                    return (
                      <TableRow key={engine.id}>
                        <th scope="row" className="p-2 text-left">
                          <DataText>{name}</DataText>
                          <div className="text-xs font-normal text-muted-foreground">
                            {groupBy && attribute != null && (
                              <span>
                                {attributeLabel(groupBy)}:{' '}
                                {formatAttributeValue(groupBy, attribute)} ·{' '}
                              </span>
                            )}
                            {name !== engine.id && engine.id}
                          </div>
                        </th>
                        <TableCell className="tabular-nums">
                          {engine.start_time_unix_ns == null
                            ? '—'
                            : new Date(
                                Number(engine.start_time_unix_ns) / 1_000_000
                              ).toLocaleString()}
                        </TableCell>
                        {(['baseline', 'candidate'] as const).map(group => (
                          <TableCell key={group} className="text-center">
                            <label className="inline-flex size-10 cursor-pointer items-center justify-center">
                              <input
                                type="checkbox"
                                aria-label={`${groups[group]}: ${name}`}
                                checked={assignments.get(engine.id) === group}
                                onChange={() => assign(engine.id, group)}
                                className="size-4 accent-primary"
                              />
                            </label>
                          </TableCell>
                        ))}
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
              {visible.length === 0 && <p className="p-3 text-sm">No runs match your search.</p>}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button disabled={!ready} onClick={() => setComparison(runs)}>
                Compare selected runs
              </Button>
              <p role="status" className="text-sm tabular-nums text-muted-foreground">
                Baseline: {runs.baseline.length} · Candidate: {runs.candidate.length}
              </p>
            </div>
          </section>
        )}
        {comparison && <ComparisonResults runs={comparison} />}
      </div>
    </div>
  );
}
