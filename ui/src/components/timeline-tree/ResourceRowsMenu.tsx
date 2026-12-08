// SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import { useRef, useState } from 'react';
import { ChevronDown, Layers3 } from 'lucide-react';
import {
  Button,
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@quent/components';
import { useSetShowNestedChartRows, useShowNestedChartRows } from '@quent/hooks';

export function ResourceRowsMenu() {
  const showNestedRows = useShowNestedChartRows();
  const setShowNestedRows = useSetShowNestedChartRows();
  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const pointerCloseRef = useRef(false);

  return (
    <DropdownMenu
      open={isOpen}
      onOpenChange={open => {
        if (open) {
          pointerCloseRef.current = false;
        }
        setIsOpen(open);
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
        className="min-w-52"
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
        <DropdownMenuCheckboxItem
          checked={showNestedRows}
          onPointerDown={() => {
            pointerCloseRef.current = true;
          }}
          onCheckedChange={checked => {
            setShowNestedRows(checked === true);
          }}
        >
          {showNestedRows ? 'Collapse' : 'Expand'} Operators/Entities rows
        </DropdownMenuCheckboxItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
