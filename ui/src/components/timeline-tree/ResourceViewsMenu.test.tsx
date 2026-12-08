// SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider as JotaiProvider, createStore } from 'jotai';
import { describe, expect, it, vi } from 'vite-plus/test';
import { expandedIdsAtom } from '@/atoms/resourceTree';
import { ResourceViewsMenu, type ResourceViewOption } from './ResourceViewsMenu';

const OPTIONS: readonly ResourceViewOption[] = [
  { id: '__operator_timeline__worker-1', label: 'Operators' },
  { id: '__long_entities__res-1', label: 'Entities' },
];

describe('ResourceViewsMenu', () => {
  it('renders nothing when there are no options', () => {
    const { container } = render(<ResourceViewsMenu options={[]} onActiveChange={vi.fn()} />);

    expect(container).toBeEmptyDOMElement();
  });

  it('renders one option as a direct toggle with its initial and accessible name', async () => {
    const user = userEvent.setup();
    const onRowClick = vi.fn();
    const onActiveChange = vi.fn();
    const store = createStore();
    store.set(expandedIdsAtom, new Set([OPTIONS[1].id]));
    render(
      <JotaiProvider store={store}>
        <div onClick={onRowClick}>
          <ResourceViewsMenu options={[OPTIONS[1]]} onActiveChange={onActiveChange} />
        </div>
      </JotaiProvider>
    );

    const trigger = screen.getByRole('button', { name: 'Entities' });
    expect(trigger).toHaveAttribute('title', 'Entities');
    expect(trigger).toHaveAttribute('aria-pressed', 'true');
    expect(trigger).toHaveTextContent('E');
    expect(within(trigger).getByText('1')).toBeInTheDocument();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    await user.click(trigger);
    expect(onActiveChange).toHaveBeenCalledWith(OPTIONS[1].id, false);
    expect(onRowClick).not.toHaveBeenCalled();

    act(() => store.set(expandedIdsAtom, new Set()));
    expect(trigger).toHaveAttribute('aria-pressed', 'false');
    expect(within(trigger).queryByText('1')).not.toBeInTheDocument();
  });

  it('toggles one option with Space without opening a menu', async () => {
    const user = userEvent.setup();
    const onActiveChange = vi.fn();
    render(<ResourceViewsMenu options={[OPTIONS[0]]} onActiveChange={onActiveChange} />);

    const trigger = screen.getByRole('button', { name: 'Operators' });
    trigger.focus();
    await user.keyboard(' ');

    expect(onActiveChange).toHaveBeenCalledWith(OPTIONS[0].id, true);
    expect(trigger).toHaveFocus();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('counts only selected sub-rows of the owner while the menu is closed', () => {
    const store = createStore();
    store.set(expandedIdsAtom, new Set(['owner', 'another-owners-sub-row']));
    render(
      <JotaiProvider store={store}>
        <ResourceViewsMenu options={OPTIONS} onActiveChange={vi.fn()} />
      </JotaiProvider>
    );

    const trigger = screen.getByRole('button', { name: 'Timeline views' });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(trigger).toHaveAccessibleDescription('0 selected');
    expect(within(trigger).queryByText('0')).not.toBeInTheDocument();

    act(() => store.set(expandedIdsAtom, ids => new Set([...ids, OPTIONS[0].id])));
    expect(trigger).toHaveAccessibleDescription('1 selected');
    expect(within(trigger).getByText('1')).toBeInTheDocument();

    act(() => store.set(expandedIdsAtom, ids => new Set([...ids, OPTIONS[1].id])));
    expect(trigger).toHaveAccessibleDescription('2 selected');
    expect(within(trigger).getByText('2')).toBeInTheDocument();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('keeps multiple options in a menu with their active states and stops row clicks', async () => {
    const user = userEvent.setup();
    const onRowClick = vi.fn();
    const onActiveChange = vi.fn();
    const store = createStore();
    store.set(expandedIdsAtom, new Set(['__long_entities__res-1']));
    render(
      <JotaiProvider store={store}>
        <div onClick={onRowClick}>
          <ResourceViewsMenu options={OPTIONS} onActiveChange={onActiveChange} />
        </div>
      </JotaiProvider>
    );

    const trigger = screen.getByRole('button', { name: 'Timeline views' });
    expect(trigger).toHaveAttribute('data-timeline-views', 'Operators Entities');
    await user.click(trigger);

    const operators = screen.getByRole('menuitemcheckbox', { name: 'Operators' });
    const entities = screen.getByRole('menuitemcheckbox', { name: 'Entities' });
    expect(operators).not.toBeChecked();
    expect(entities).toBeChecked();

    await user.click(operators);
    expect(onActiveChange).toHaveBeenCalledWith('__operator_timeline__worker-1', true);
    expect(onRowClick).not.toHaveBeenCalled();
    await waitFor(() => expect(operators).not.toBeInTheDocument());
    expect(trigger).not.toHaveFocus();
  });

  it('blurs the trigger when dismissed via outside pointer down', async () => {
    const user = userEvent.setup();
    render(<ResourceViewsMenu options={OPTIONS} onActiveChange={vi.fn()} />);

    const trigger = screen.getByRole('button', { name: 'Timeline views' });
    await user.click(trigger);
    expect(screen.getByRole('menuitemcheckbox', { name: 'Operators' })).toBeInTheDocument();

    fireEvent.pointerDown(document.body);
    await waitFor(() =>
      expect(screen.queryByRole('menuitemcheckbox', { name: 'Operators' })).not.toBeInTheDocument()
    );
    expect(trigger).not.toHaveFocus();
  });

  it('keeps focus on the trigger when toggling an option with the keyboard', async () => {
    const user = userEvent.setup();
    const onActiveChange = vi.fn();
    render(<ResourceViewsMenu options={OPTIONS} onActiveChange={onActiveChange} />);

    const trigger = screen.getByRole('button', { name: 'Timeline views' });
    trigger.focus();
    await user.keyboard('{Enter}');

    const operators = await screen.findByRole('menuitemcheckbox', { name: 'Operators' });
    expect(operators).toBeInTheDocument();

    await user.keyboard('{Enter}');
    expect(onActiveChange).toHaveBeenCalledWith('__operator_timeline__worker-1', true);
    await waitFor(() => expect(operators).not.toBeInTheDocument());
    expect(trigger).toHaveFocus();
  });

  it('keeps focus on the trigger when closed with Escape', async () => {
    const user = userEvent.setup();
    const onActiveChange = vi.fn();
    render(<ResourceViewsMenu options={OPTIONS} onActiveChange={onActiveChange} />);

    const trigger = screen.getByRole('button', { name: 'Timeline views' });
    trigger.focus();
    await user.keyboard('{Enter}');
    await screen.findByRole('menuitemcheckbox', { name: 'Operators' });

    await user.keyboard('{Escape}');
    await waitFor(() =>
      expect(screen.queryByRole('menuitemcheckbox', { name: 'Operators' })).not.toBeInTheDocument()
    );
    expect(onActiveChange).not.toHaveBeenCalled();
    expect(trigger).toHaveFocus();
  });
});
