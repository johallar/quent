// SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

export const MIN_RUNS_PER_GROUP = 3;

interface RunQuery {
  instance_name: string | null;
  completed_s: number | null;
}

interface DurationSummary {
  median: number;
  min: number;
  max: number;
  count: number;
}

type SpreadStatus = 'within-spread' | 'beyond-spread' | 'insufficient-samples';

interface QueryComparison {
  name: string;
  baseline: DurationSummary | null;
  candidate: DurationSummary | null;
  delta: number | null;
  percent: number | null;
  status: SpreadStatus;
}

function summarize(samples: number[]): DurationSummary | null {
  if (!samples.length) {
    return null;
  }
  const sorted = [...samples].sort((a, b) => a - b);
  const min = sorted[0];
  const max = sorted[sorted.length - 1];
  const lower = sorted[Math.floor((sorted.length - 1) / 2)];
  const upper = sorted[Math.floor(sorted.length / 2)];
  return { median: lower + (upper - lower) / 2, min, max, count: sorted.length };
}

function collectSamples(runs: readonly (readonly RunQuery[])[]) {
  const samples = new Map<string, number[]>();
  let unnamed = 0;
  let ambiguous = 0;
  for (const run of runs) {
    const byName = new Map<string, number | null>();
    const duplicates = new Set<string>();
    for (const query of run) {
      const name = query.instance_name?.trim();
      if (!name) {
        unnamed++;
        continue;
      }
      if (byName.has(name)) {
        duplicates.add(name);
      }
      byName.set(name, query.completed_s);
    }
    ambiguous += duplicates.size;
    for (const [name, duration] of byName) {
      const values = samples.get(name) ?? [];
      if (!duplicates.has(name) && duration != null && Number.isFinite(duration) && duration >= 0) {
        values.push(duration);
      }
      samples.set(name, values);
    }
  }
  return { samples, unnamed, ambiguous };
}

export function compareRunSets(
  baselineRuns: readonly (readonly RunQuery[])[],
  candidateRuns: readonly (readonly RunQuery[])[]
) {
  const baseline = collectSamples(baselineRuns);
  const candidate = collectSamples(candidateRuns);
  const names = new Set([...baseline.samples.keys(), ...candidate.samples.keys()]);
  const rows: QueryComparison[] = Array.from(names, name => {
    const left = summarize(baseline.samples.get(name) ?? []);
    const right = summarize(candidate.samples.get(name) ?? []);
    const delta = left && right ? right.median - left.median : null;
    const percent = delta != null && left && left.median > 0 ? (delta / left.median) * 100 : null;
    let status: SpreadStatus = 'insufficient-samples';
    if (
      left &&
      right &&
      delta != null &&
      left.count >= MIN_RUNS_PER_GROUP &&
      right.count >= MIN_RUNS_PER_GROUP
    ) {
      const spread = Math.max(left.max - left.min, right.max - right.min);
      status = Math.abs(delta) <= spread ? 'within-spread' : 'beyond-spread';
    }
    return { name, baseline: left, candidate: right, delta, percent, status };
  });
  const order = { 'beyond-spread': 0, 'within-spread': 1, 'insufficient-samples': 2 };
  rows.sort(
    (a, b) =>
      order[a.status] - order[b.status] ||
      Math.abs(b.delta ?? 0) - Math.abs(a.delta ?? 0) ||
      a.name.localeCompare(b.name, undefined, { numeric: true })
  );
  return {
    rows,
    unnamed: baseline.unnamed + candidate.unnamed,
    ambiguous: baseline.ambiguous + candidate.ambiguous,
  };
}
