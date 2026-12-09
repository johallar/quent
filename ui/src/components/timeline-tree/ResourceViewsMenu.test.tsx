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

  it('keeps the single-option toggle visible both on and off', async () => {
    const user = userEvent.setup();
    const onRowClick = vi.fn();
    const store = createStore();
    const onActiveChange = vi.fn((id: string, isActive: boolean) => {
      store.set(expandedIdsAtom, isActive ? new Set([id]) : new Set());
    });
    render(
      <JotaiProvider store={store}>
        <div onClick={onRowClick}>
          <ResourceViewsMenu options={[OPTIONS[1]]} onActiveChange={onActiveChange} />
        </div>
      </JotaiProvider>
    );

    const trigger = screen.getByRole('button', { name: 'Entities' });
    expect(trigger).not.toHaveAttribute('title');
    expect(trigger).toHaveAttribute('aria-pressed', 'false');
    expect(trigger).toBeVisible();
    expect(trigger).toHaveClass(
      'border-input/60',
      'hover:border-muted-foreground/60',
      'opacity-43',
      'group-hover/tree-row:not-hover:not-focus-visible:opacity-90',
      'group-hover/tree-row:not-hover:not-focus-visible:border-muted-foreground/45',
      'group-hover/tree-row:not-hover:not-focus-visible:text-foreground/90',
      'hover:opacity-100',
      'focus-visible:opacity-100'
    );
    expect(trigger).not.toHaveClass('bg-accent');
    expect(trigger).toHaveTextContent(/^EN$/);
    expect(trigger.lastElementChild).toHaveClass('size-3.5', 'shrink-0');
    expect(trigger.querySelector('svg')).toBeNull();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    await user.click(trigger);
    await user.unhover(trigger);
    expect(onActiveChange).toHaveBeenCalledWith(OPTIONS[1].id, true);
    expect(trigger).toHaveAttribute('aria-pressed', 'true');
    expect(trigger).toHaveClass(
      'border-muted-foreground/45',
      'bg-accent',
      'text-accent-foreground',
      'opacity-100'
    );
    expect(trigger).not.toHaveClass('group-hover/tree-row:not-hover:not-focus-visible:opacity-90');

    await user.click(trigger);
    await user.unhover(trigger);
    expect(onActiveChange).toHaveBeenLastCalledWith(OPTIONS[1].id, false);
    expect(onRowClick).not.toHaveBeenCalled();
    expect(trigger).toHaveAttribute('aria-pressed', 'false');
    expect(trigger).toHaveTextContent(/^EN$/);
    expect(trigger).toBeVisible();
    expect(trigger).toHaveClass('border-input/60');
  });

  it.each(OPTIONS)(
    'shows the next action for $label to the right after a short hover delay',
    async option => {
      const user = userEvent.setup();
      const store = createStore();
      render(
        <JotaiProvider store={store}>
          <ResourceViewsMenu options={[option]} onActiveChange={vi.fn()} />
        </JotaiProvider>
      );

      const trigger = screen.getByRole('button', { name: option.label });
      await user.hover(trigger);
      expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();

      const tooltip = await screen.findByRole('tooltip');
      expect(tooltip).toHaveTextContent(`Show ${option.label}`);
      expect(tooltip).toHaveAttribute('data-side', 'right');

      act(() => store.set(expandedIdsAtom, new Set([option.id])));
      expect(tooltip).toHaveTextContent(`Hide ${option.label}`);
    }
  );

  it('shows the tooltip on keyboard focus and toggles with Space without opening a menu', async () => {
    const user = userEvent.setup();
    const onActiveChange = vi.fn();
    render(<ResourceViewsMenu options={[OPTIONS[0]]} onActiveChange={onActiveChange} />);

    const trigger = screen.getByRole('button', { name: 'Operators' });
    expect(trigger).toHaveTextContent(/^OP$/);
    await user.tab();
    expect(trigger).toHaveFocus();
    expect(screen.getByRole('tooltip')).toHaveTextContent('Show Operators');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
    await user.keyboard(' ');

    expect(onActiveChange).toHaveBeenCalledWith(OPTIONS[0].id, true);
    expect(trigger).toHaveFocus();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('counts only selected sub-rows and keeps the badge and caret in one fixed slot', () => {
    const store = createStore();
    store.set(expandedIdsAtom, new Set(['owner', 'another-owners-sub-row']));
    render(
      <JotaiProvider store={store}>
        <ResourceViewsMenu options={OPTIONS} onActiveChange={vi.fn()} />
      </JotaiProvider>
    );

    const trigger = screen.getByRole('button', { name: 'Timeline views' });
    const caret = trigger.querySelector('.lucide-chevron-down');
    const indicator = caret?.parentElement;
    expect(indicator).toHaveClass('size-3.5', 'shrink-0');
    expect(trigger.firstElementChild).toBe(indicator);
    expect(trigger.lastElementChild).toHaveClass('size-3.5', 'shrink-0');
    expect(trigger.lastElementChild?.querySelector('.lucide-layers-3')).not.toBeNull();
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(trigger).toHaveAccessibleDescription('0 selected');
    expect(within(trigger).queryByText('0')).not.toBeInTheDocument();

    act(() => store.set(expandedIdsAtom, ids => new Set([...ids, OPTIONS[0].id])));
    expect(trigger).toHaveAccessibleDescription('1 selected');
    expect(within(trigger).getByText('1').parentElement).toBe(indicator);

    act(() => store.set(expandedIdsAtom, ids => new Set([...ids, OPTIONS[1].id])));
    expect(trigger).toHaveAccessibleDescription('2 selected');
    expect(within(trigger).getByText('2').parentElement).toBe(indicator);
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
