// SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vite-plus/test';
import { compareRunSets } from './runSetComparison';

const query = (name: string | null, seconds: number | null) => ({
  instance_name: name,
  completed_s: seconds,
});
const runs = (name: string, ...durations: number[]) =>
  durations.map(duration => [query(name, duration)]);

describe('compareRunSets', () => {
  it('compares unpaired medians against the wider group range, including the boundary', () => {
    const baseline = runs('Q1', 11, 9, 10);
    expect(compareRunSets(baseline, runs('Q1', 14, 8, 12, 18)).rows).toEqual([
      {
        name: 'Q1',
        baseline: { median: 10, min: 9, max: 11, count: 3 },
        candidate: { median: 13, min: 8, max: 18, count: 4 },
        delta: 3,
        percent: 30,
        status: 'within-spread',
      },
    ]);
    expect(compareRunSets(baseline, runs('Q1', 12, 12, 12)).rows[0].status).toBe('within-spread');
    expect(compareRunSets(baseline, runs('Q1', 5, 6, 7)).rows[0]).toMatchObject({
      delta: -4,
      percent: -40,
      status: 'beyond-spread',
    });
  });

  it('uses at most one valid sample per query per run and reports incomplete coverage', () => {
    const result = compareRunSets(
      [
        [query(' Q1 ', 0), query('Baseline only', 1), query(null, 5)],
        [query('Q1', 2), query('Q1', null)],
        [query('Q1', null)],
        [query('Q1', -1)],
        [query('Q1', Infinity)],
        [query('Q1', 0)],
      ],
      runs('Q1', 1, 2, 3)
    );
    expect(result).toMatchObject({ unnamed: 1, ambiguous: 1 });
    expect(result.rows).toEqual([
      {
        name: 'Q1',
        baseline: { median: 0, min: 0, max: 0, count: 2 },
        candidate: { median: 2, min: 1, max: 3, count: 3 },
        delta: 2,
        percent: null,
        status: 'insufficient-samples',
      },
      {
        name: 'Baseline only',
        baseline: { median: 1, min: 1, max: 1, count: 1 },
        candidate: null,
        delta: null,
        percent: null,
        status: 'insufficient-samples',
      },
    ]);
  });
});
