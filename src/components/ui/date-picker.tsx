"use client";

import { format } from "date-fns";
import { enGB } from "date-fns/locale";
import { useEffect, useRef, useState } from "react";
import { CalendarIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

type DatePickerProps = {
  name?: string;
  value?: Date | null;
  defaultValue?: Date;
  onValueChange?: (date: Date | undefined) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
};

export function DatePicker({
  name,
  value,
  defaultValue,
  onValueChange,
  placeholder = "Pick a date",
  disabled = false,
  className,
}: DatePickerProps) {
  const [uncontrolledValue, setUncontrolledValue] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  const [portalContainer, setPortalContainer] = useState<HTMLElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const selected = value === undefined ? uncontrolledValue : value ?? undefined;

  useEffect(() => {
    setPortalContainer(triggerRef.current?.closest("dialog") ?? null);
  }, []);

  function handleSelect(date: Date | undefined) {
    if (value === undefined) setUncontrolledValue(date);
    onValueChange?.(date);
    if (date) setOpen(false);
  }

  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            ref={triggerRef}
            type="button"
            variant="outline"
            disabled={disabled}
            className={cn(
              "w-full justify-start text-left font-normal",
              !selected && "text-muted-foreground",
              className,
            )}
          >
            <CalendarIcon aria-hidden="true" />
            {selected ? format(selected, "dd/MM/yyyy") : placeholder}
          </Button>
        </PopoverTrigger>
        <PopoverContent container={portalContainer ?? undefined} className="w-auto p-0" align="start">
          <Calendar mode="single" locale={enGB} selected={selected} onSelect={handleSelect} autoFocus />
        </PopoverContent>
      </Popover>
      {name && (
        <input
          type="hidden"
          name={name}
          value={selected ? format(selected, "yyyy-MM-dd") : ""}
        />
      )}
    </>
  );
}
