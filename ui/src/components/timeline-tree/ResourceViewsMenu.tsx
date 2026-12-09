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
  Tooltip,
  TooltipPopup,
  TooltipTrigger,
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
  'ml-1 h-5 shrink-0 gap-0.5 border px-[3px] text-[11px] text-muted-foreground hover:text-foreground focus-visible:text-foreground [&_svg]:size-3.5';
const rowViewSlotClassName = 'grid size-3.5 shrink-0 place-items-center';

function useResourceViewActive(id: string) {
  const activeAtom = useMemo(() => atom(get => get(expandedIdsAtom).has(id)), [id]);
  return useAtomValue(activeAtom);
}

function ResourceViewMenuIndicator({ count }: { count: number }) {
  return (
    <span aria-hidden="true" className={rowViewSlotClassName}>
      {count > 0 && (
        <Badge className="pointer-events-none col-start-1 row-start-1 size-3.5 rounded-full border-0 p-0 text-[9px] leading-none tabular-nums group-hover/info:invisible group-focus-visible/views:invisible group-data-[state=open]/views:invisible">
          {count > 9 ? '9+' : count}
        </Badge>
      )}
      <ChevronDown className="invisible col-start-1 row-start-1 group-hover/info:visible group-focus-visible/views:visible group-data-[state=open]/views:visible" />
    </span>
  );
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
    <Tooltip>
      <TooltipTrigger
        delay={150}
        render={
          <Button
            type="button"
            variant="ghost"
            size="xs"
            aria-label={option.label}
            aria-pressed={isActive}
            data-timeline-views={option.label}
            className={cn(
              rowViewButtonClassName,
              'font-mono transition',
              isActive
                ? 'border-muted-foreground/45 bg-accent text-accent-foreground opacity-100'
                : [
                    'border-input/60 opacity-43 hover:border-muted-foreground/60 focus-visible:border-muted-foreground/60',
                    'group-hover/tree-row:not-hover:not-focus-visible:border-muted-foreground/45',
                    'group-hover/tree-row:not-hover:not-focus-visible:opacity-90 hover:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100',
                    'group-hover/tree-row:not-hover:not-focus-visible:text-foreground/90',
                    '[.dark_&]:text-muted-foreground/75 [.dark_&]:hover:text-foreground [.dark_&]:focus-visible:text-foreground',
                  ]
            )}
            onClick={event => {
              event.stopPropagation();
              onActiveChange(option.id, !isActive);
            }}
          >
            <span aria-hidden="true" className="flex size-3.5 shrink-0 items-center justify-center">
              {option.label.slice(0, 2).toUpperCase()}
            </span>
          </Button>
        }
      />
      <TooltipPopup side="right" sideOffset={6}>
        {`${isActive ? 'Hide' : 'Show'} ${option.label}`}
      </TooltipPopup>
    </Tooltip>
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
            'group/views border-transparent group-hover/info:border-input focus-visible:border-input data-[state=open]:border-input data-[state=open]:bg-accent'
          )}
          onClick={stopRowClick}
        >
          <ResourceViewMenuIndicator count={selectedCount} />
          <span aria-hidden="true" className={rowViewSlotClassName}>
            <Layers3 />
          </span>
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
