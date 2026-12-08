// SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider as JotaiProvider, createStore } from 'jotai';
import { describe, expect, it } from 'vite-plus/test';
import { showNestedChartRowsAtom } from '@quent/hooks/testing';
import { ResourceRowsMenu } from './ResourceRowsMenu';

describe('ResourceRowsMenu', () => {
  it('toggles the global attached-row state from one header checkbox', async () => {
    const user = userEvent.setup();
    const store = createStore();
    render(
      <JotaiProvider store={store}>
        <ResourceRowsMenu />
      </JotaiProvider>
    );

    const trigger = screen.getByRole('button', { name: 'Resource row views' });
    expect(trigger).toHaveAttribute('title', 'Resource row views');
    await user.click(trigger);

    const checkbox = screen.getByRole('menuitemcheckbox', {
      name: 'Expand Operators/Entities rows',
    });
    expect(checkbox).not.toBeChecked();
    expect(screen.getAllByRole('menuitemcheckbox')).toHaveLength(1);

    await user.click(checkbox);
    expect(store.get(showNestedChartRowsAtom)).toBe(true);
    await waitFor(() => expect(checkbox).not.toBeInTheDocument());
    expect(trigger).not.toHaveFocus();
  });

  it('keeps trigger focus after keyboard selection', async () => {
    const user = userEvent.setup();
    const store = createStore();
    store.set(showNestedChartRowsAtom, true);
    render(
      <JotaiProvider store={store}>
        <ResourceRowsMenu />
      </JotaiProvider>
    );

    const trigger = screen.getByRole('button', { name: 'Resource row views' });
    trigger.focus();
    await user.keyboard('{Enter}');

    const checkbox = await screen.findByRole('menuitemcheckbox', {
      name: 'Collapse Operators/Entities rows',
    });
    expect(checkbox).toBeChecked();
    await user.keyboard('{Enter}');

    expect(store.get(showNestedChartRowsAtom)).toBe(false);
    await waitFor(() => expect(checkbox).not.toBeInTheDocument());
    expect(trigger).toHaveFocus();
  });
});
