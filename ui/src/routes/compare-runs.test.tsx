// SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vite-plus/test';
import { http, HttpResponse } from 'msw/http';
import { server } from '@/test/mocks/server';
import { renderWithRouter, screen, userEvent, within } from '@/test/test-utils';

const API = 'http://localhost:8000/api';
const engines = Array.from({ length: 6 }, (_, index) => ({
  id: String(index),
  instance_name: `Run ${index + 1}`,
  custom_attributes: [],
}));
const catalog = http.get(`${API}/engines`, () =>
  HttpResponse.json({ items: engines, initial_group_by_attribute: null })
);

describe('Compare runs', () => {
  it('compares six distinct runs from the engine catalog and retries a failed run', async () => {
    const requests: string[] = [];
    let failed = false;
    server.use(
      catalog,
      http.get(`${API}/engines/:engineId/queries`, ({ params }) => {
        const id = String(params.engineId);
        requests.push(id);
        if (id === '5' && !failed) {
          failed = true;
          return new HttpResponse(null, { status: 500 });
        }
        const index = Number(id);
        return HttpResponse.json({
          items: [
            { id: `${id}-a`, instance_name: 'Q1', completed_s: [9, 10, 11, 10, 11, 12][index] },
            { id: `${id}-b`, instance_name: 'Q2', completed_s: index < 3 ? 10 : 15 },
            { id: `${id}-c`, instance_name: 'Q3', completed_s: index === 0 ? null : 10 },
          ],
          initial_group_by_attribute: null,
        });
      })
    );
    const user = userEvent.setup();
    renderWithRouter();
    await user.click(await screen.findByRole('link', { name: 'Compare runs' }));

    const button = screen.getByRole('button', { name: 'Compare selected runs' });
    expect(button).toBeDisabled();
    const firstBaseline = await screen.findByRole('checkbox', { name: 'Baseline: Run 1' });
    await user.click(firstBaseline);
    await user.click(screen.getByRole('checkbox', { name: 'Candidate: Run 1' }));
    expect(firstBaseline).not.toBeChecked();

    for (let run = 1; run <= 6; run++) {
      const group = run <= 3 ? 'Baseline' : 'Candidate';
      await user.click(screen.getByRole('checkbox', { name: `${group}: Run ${run}` }));
    }
    expect(requests).toEqual([]);
    await user.type(screen.getByRole('textbox', { name: 'Search runs' }), 'Run 6');
    expect(screen.queryByRole('checkbox', { name: 'Baseline: Run 1' })).not.toBeInTheDocument();
    await user.click(button);
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load queries for 1');
    expect(
      screen.queryByRole('table', { name: 'Query duration comparison' })
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Retry' }));

    const table = await screen.findByRole('table', { name: 'Query duration comparison' });
    const noisy = within(table).getByRole('row', { name: /^Q1\b/ });
    expect(noisy).toHaveTextContent('10.00s');
    expect(noisy).toHaveTextContent('9.00s – 11.00s');
    expect(noisy).toHaveTextContent('11.00s');
    expect(noisy).toHaveTextContent('10.00s – 12.00s');
    expect(noisy).toHaveTextContent('+1.00s');
    expect(noisy).toHaveTextContent('+10.0%');
    expect(noisy).toHaveTextContent('Within noise');
    expect(within(table).getByRole('row', { name: /^Q2\b/ })).toHaveTextContent('Beyond spread');
    const incomplete = within(table).getByRole('row', { name: /^Q3\b/ });
    expect(incomplete).toHaveTextContent('2/3 runs');
    expect(incomplete).toHaveTextContent('Insufficient samples');
    expect([...requests].sort()).toEqual(['0', '1', '2', '3', '4', '5', '5']);

    await user.click(screen.getByRole('checkbox', { name: 'Candidate: Run 6' }));
    expect(button).toBeDisabled();
    expect(table).not.toBeInTheDocument();
  });
});
