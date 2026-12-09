// SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import { useMemo, useRef } from 'react';
import { atom, useAtomValue, useSetAtom } from 'jotai';
import { ChevronDown, Layers3 } from 'lucide-react';
import {
  Button,
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@quent/components';
import { expandedIdsAtom } from '@/atoms/resourceTree';

export interface ResourceRowGroup {
  rowType: string;
  label: string;
  rowIds: readonly string[];
}

function ResourceRowGroupCheckbox({ group: { label, rowIds } }: { group: ResourceRowGroup }) {
  const checkedAtom = useMemo(
    () =>
      atom<boolean | 'indeterminate'>(get => {
        const expandedIds = get(expandedIdsAtom);
        if (!rowIds.some(id => expandedIds.has(id))) {
          return false;
        }
        return rowIds.every(id => expandedIds.has(id)) ? true : 'indeterminate';
      }),
    [rowIds]
  );
  const checked = useAtomValue(checkedAtom);
  const setExpandedIds = useSetAtom(expandedIdsAtom);

  return (
    <DropdownMenuCheckboxItem
      showBox
      disabled={rowIds.length === 0}
      checked={checked}
      onSelect={event => event.preventDefault()}
      onCheckedChange={show => {
        setExpandedIds(previous => {
          const next = new Set(previous);
          for (const id of rowIds) {
            if (show) {
              next.add(id);
            } else {
              next.delete(id);
            }
          }
          return next;
        });
      }}
    >
      {label}
    </DropdownMenuCheckboxItem>
  );
}

export function ResourceRowsMenu({ groups }: { groups: readonly ResourceRowGroup[] }) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const pointerCloseRef = useRef(false);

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
          variant="outline"
          size="xs"
          aria-label="Resource row views"
          title="Resource row views"
          className="h-5 shrink-0 gap-0.5 px-[3px] text-[11px] text-muted-foreground [&_svg]:size-3.5"
        >
          <Layers3 />
          <ChevronDown />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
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
        <DropdownMenuLabel className="text-xs">Resource rows</DropdownMenuLabel>
        {groups.map(group => (
          <ResourceRowGroupCheckbox key={group.rowType} group={group} />
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
