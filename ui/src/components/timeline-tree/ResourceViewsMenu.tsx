// SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import { useMemo, useRef, type MouseEvent } from 'react';
import { atom, useAtomValue } from 'jotai';
import { ChevronDown, Layers3 } from 'lucide-react';
import {
  Badge,
  Button,
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@quent/components';
import { cn } from '@quent/utils';
import { expandedIdsAtom } from '@/atoms/resourceTree';

export interface ResourceViewOption {
  id: string;
  label: string;
}

interface ResourceViewsMenuProps {
  options: readonly ResourceViewOption[];
  onActiveChange: (id: string, isActive: boolean) => void;
}

const rowViewButtonClassName =
  'ml-1 h-5 shrink-0 gap-0.5 border border-transparent px-[3px] text-[11px] text-muted-foreground group-hover/info:border-input hover:text-foreground focus-visible:border-input focus-visible:text-foreground [&_svg]:size-3.5';

function useResourceViewActive(id: string) {
  const activeAtom = useMemo(() => atom(get => get(expandedIdsAtom).has(id)), [id]);
  return useAtomValue(activeAtom);
}

function SelectedViewBadge({ count }: { count: number }) {
  return count > 0 ? (
    <Badge
      aria-hidden="true"
      className="pointer-events-none h-3 min-w-3 rounded-full border-0 px-0.5 py-0 text-[9px] leading-none tabular-nums"
    >
      {count}
    </Badge>
  ) : null;
}

function ResourceViewMenuItem({
  option,
  onActiveChange,
  onPointerSelect,
}: {
  option: ResourceViewOption;
  onActiveChange: (id: string, isActive: boolean) => void;
  onPointerSelect: () => void;
}) {
  const isActive = useResourceViewActive(option.id);

  return (
    <DropdownMenuCheckboxItem
      checked={isActive}
      onPointerDown={onPointerSelect}
      onCheckedChange={checked => {
        onActiveChange(option.id, checked === true);
      }}
    >
      {option.label}
    </DropdownMenuCheckboxItem>
  );
}

function ResourceViewToggle({
  option,
  onActiveChange,
}: {
  option: ResourceViewOption;
  onActiveChange: (id: string, isActive: boolean) => void;
}) {
  const isActive = useResourceViewActive(option.id);

  return (
    <Button
      type="button"
      variant="ghost"
      size="xs"
      aria-label={option.label}
      aria-pressed={isActive}
      title={option.label}
      data-timeline-views={option.label}
      className={cn(rowViewButtonClassName, 'group/views')}
      onClick={event => {
        event.stopPropagation();
        onActiveChange(option.id, !isActive);
      }}
    >
      <span aria-hidden="true" className="grid size-3.5 shrink-0 place-items-center">
        <Layers3 className="group-hover/info:hidden group-focus-visible/views:hidden" />
        <span className="hidden group-hover/info:inline group-focus-visible/views:inline">
          {option.label.charAt(0).toUpperCase()}
        </span>
      </span>
      <SelectedViewBadge count={Number(isActive)} />
    </Button>
  );
}

export function ResourceViewsMenu({ options, onActiveChange }: ResourceViewsMenuProps) {
  if (options.length === 0) {
    return null;
  }

  if (options.length === 1) {
    return <ResourceViewToggle option={options[0]} onActiveChange={onActiveChange} />;
  }

  return <ResourceViewsDropdown options={options} onActiveChange={onActiveChange} />;
}

function ResourceViewsDropdown({ options, onActiveChange }: ResourceViewsMenuProps) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const pointerCloseRef = useRef(false);
  const selectedCountAtom = useMemo(
    () =>
      atom(get => {
        const expandedIds = get(expandedIdsAtom);
        return options.filter(option => expandedIds.has(option.id)).length;
      }),
    [options]
  );
  const selectedCount = useAtomValue(selectedCountAtom);
  const stopRowClick = (event: MouseEvent) => event.stopPropagation();

  return (
    <DropdownMenu
      onOpenChange={open => {
        if (open) {
          pointerCloseRef.current = false;
        }
      }}
    >
      <DropdownMenuTrigger asChild>
        <Button
          ref={triggerRef}
          type="button"
          variant="ghost"
          size="xs"
          aria-label="Timeline views"
          aria-description={`${selectedCount} selected`}
          title="Timeline views"
          data-timeline-views={options.map(option => option.label).join(' ')}
          className={cn(
            rowViewButtonClassName,
            'group/views data-[state=open]:border-input data-[state=open]:bg-accent'
          )}
          onClick={stopRowClick}
        >
          <Layers3 aria-hidden="true" />
          <SelectedViewBadge count={selectedCount} />
          <ChevronDown
            aria-hidden="true"
            className="hidden group-hover/info:block group-focus-visible/views:block group-data-[state=open]/views:block"
          />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="min-w-44"
        onClick={stopRowClick}
        onCloseAutoFocus={event => {
          // Only blur after pointer dismissal so keyboard users keep focus on the trigger.
          if (pointerCloseRef.current) {
            pointerCloseRef.current = false;
            event.preventDefault();
            triggerRef.current?.blur();
          }
        }}
        onPointerDownOutside={() => {
          pointerCloseRef.current = true;
        }}
      >
        <DropdownMenuLabel className="text-xs">Timeline views</DropdownMenuLabel>
        {options.map(option => (
          <ResourceViewMenuItem
            key={option.id}
            option={option}
            onActiveChange={onActiveChange}
            onPointerSelect={() => {
              pointerCloseRef.current = true;
            }}
          />
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
