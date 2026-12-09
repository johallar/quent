// SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider as JotaiProvider, createStore } from 'jotai';
import { describe, expect, it } from 'vite-plus/test';
import { expandedIdsAtom } from '@/atoms/resourceTree';
import { ResourceRowsMenu, type ResourceRowGroup } from './ResourceRowsMenu';

const GROUPS: readonly ResourceRowGroup[] = [
  { rowType: 'operators', label: 'Operators', rowIds: ['operators-a', 'operators-b'] },
  { rowType: 'entities', label: 'Entities', rowIds: ['entities-a', 'entities-b'] },
];

describe('ResourceRowsMenu', () => {
  it.each([
    { state: 'false', active: [], expected: GROUPS[0].rowIds },
    { state: 'mixed', active: ['operators-a'], expected: GROUPS[0].rowIds },
    { state: 'true', active: GROUPS[0].rowIds, expected: [] },
  ])('toggles only the chosen group when it starts $state', async ({ state, active, expected }) => {
    const user = userEvent.setup();
    const store = createStore();
    store.set(expandedIdsAtom, new Set(['parent', 'entities-a', ...active]));
    render(
      <JotaiProvider store={store}>
        <ResourceRowsMenu groups={GROUPS} />
      </JotaiProvider>
    );

    const trigger = screen.getByRole('button', { name: 'Resource row views' });
    await user.click(trigger);

    const operators = screen.getByRole('menuitemcheckbox', { name: 'Operators' });
    const entities = screen.getByRole('menuitemcheckbox', { name: 'Entities' });
    expect(operators).toHaveAttribute('aria-checked', state);
    expect(entities).toHaveAttribute('aria-checked', 'mixed');
    expect(entities.querySelector('svg')).toHaveClass('lucide-minus');

    await user.click(operators);
    expect(store.get(expandedIdsAtom)).toEqual(new Set(['parent', 'entities-a', ...expected]));
    expect(operators).toHaveAttribute('aria-checked', state === 'true' ? 'false' : 'true');
    expect(trigger).toHaveAttribute('aria-expanded', 'true');

    await user.click(entities);
    expect(entities).toBeChecked();
    expect(trigger).toHaveAttribute('aria-expanded', 'true');

    fireEvent.pointerDown(document.body);
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
    expect(trigger).not.toHaveFocus();
  });

  it('keeps the menu open on keyboard selection and restores focus on Escape', async () => {
    const user = userEvent.setup();
    const store = createStore();
    render(
      <JotaiProvider store={store}>
        <ResourceRowsMenu groups={GROUPS} />
      </JotaiProvider>
    );

    const trigger = screen.getByRole('button', { name: 'Resource row views' });
    trigger.focus();
    await user.keyboard('{Enter}');

    const checkbox = await screen.findByRole('menuitemcheckbox', { name: 'Operators' });
    act(() => store.set(expandedIdsAtom, new Set(['operators-a'])));
    expect(checkbox).toHaveAttribute('aria-checked', 'mixed');
    await user.keyboard('{Enter}');

    expect(store.get(expandedIdsAtom)).toEqual(new Set(GROUPS[0].rowIds));
    expect(checkbox).toBeChecked();
    expect(checkbox).toHaveFocus();

    await user.keyboard('{Escape}');
    await waitFor(() => expect(checkbox).not.toBeInTheDocument());
    expect(trigger).toHaveFocus();
  });

  it('shows an empty group as unchecked and disabled', async () => {
    const user = userEvent.setup();
    render(<ResourceRowsMenu groups={[{ ...GROUPS[0], rowIds: [] }, GROUPS[1]]} />);

    await user.click(screen.getByRole('button', { name: 'Resource row views' }));
    const checkbox = screen.getByRole('menuitemcheckbox', { name: 'Operators' });
    expect(checkbox).not.toBeChecked();
    expect(checkbox).toHaveAttribute('aria-disabled', 'true');
  });
});
