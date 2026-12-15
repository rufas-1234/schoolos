"use client";

import type { ChangeEvent, InputHTMLAttributes } from "react";
import { useEffect, useRef, useState } from "react";
import { enGB } from "date-fns/locale";
import { CalendarIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  formatDateInputValue,
  isDateInputValueInRange,
  parseDateInputValue,
} from "@/lib/date-input-format";
import { cn } from "@/lib/utils";

type DateInputProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "type" | "value" | "defaultValue" | "onChange"
> & {
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  yearNavigation?: boolean;
};

function toLocalDate(value: string | null): Date | undefined {
  if (!value) return undefined;
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day, 12);
}

function toIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function DateInput({
  name,
  value,
  defaultValue,
  onValueChange,
  min,
  max,
  required,
  disabled,
  className,
  placeholder = "DD/MM/YYYY",
  yearNavigation = false,
  ...inputProps
}: DateInputProps) {
  const [internalValue, setInternalValue] = useState(defaultValue ?? "");
  const [previousValue, setPreviousValue] = useState(value);
  const [draft, setDraft] = useState(formatDateInputValue(value ?? defaultValue));
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [focusCalendarOnOpen, setFocusCalendarOnOpen] = useState(true);
  const [portalContainer, setPortalContainer] = useState<HTMLElement | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const minDateValue = typeof min === "string" ? min : undefined;
  const maxDateValue = typeof max === "string" ? max : undefined;

  useEffect(() => {
    setPortalContainer(inputRef.current?.closest("dialog") ?? null);
  }, []);

  if (value !== previousValue) {
    setPreviousValue(value);
    setDraft(formatDateInputValue(value));
  }

  const isoValue = value ?? internalValue;
  const parsedDraft = parseDateInputValue(draft);
  const isValid = parsedDraft !== null &&
    isDateInputValueInRange(parsedDraft, minDateValue, maxDateValue);
  const selectedDate = toLocalDate(isValid ? parsedDraft : isoValue || null);

  function updateValue(nextValue: string) {
    if (value === undefined) setInternalValue(nextValue);
    onValueChange?.(nextValue);
  }

  function requestFilterSubmit() {
    const form = inputRef.current?.form;
    if (form?.hasAttribute("data-smart-filter")) {
      window.requestAnimationFrame(() => form.requestSubmit());
    }
  }

  function handleTextChange(event: ChangeEvent<HTMLInputElement>) {
    event.stopPropagation();
    const nextDraft = event.currentTarget.value;
    setDraft(nextDraft);
    const parsed = parseDateInputValue(nextDraft);
    if (parsed && isDateInputValueInRange(parsed, minDateValue, maxDateValue)) {
      updateValue(parsed);
      inputRef.current?.setCustomValidity("");
      requestFilterSubmit();
    } else if (nextDraft === "") {
      updateValue("");
      inputRef.current?.setCustomValidity("");
    } else {
      inputRef.current?.setCustomValidity("Enter a valid date as DD/MM/YYYY within the allowed range.");
    }
  }

  function handleSelect(date: Date | undefined) {
    if (!date) return;
    const nextValue = toIsoDate(date);
    updateValue(nextValue);
    setDraft(formatDateInputValue(nextValue));
    inputRef.current?.setCustomValidity("");
    setCalendarOpen(false);
    requestFilterSubmit();
  }

  return (
    <span className="relative block w-full">
      <input
        {...inputProps}
        ref={inputRef}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        placeholder={placeholder}
        required={required}
        disabled={disabled}
        value={draft}
        onChange={handleTextChange}
        onClick={(event) => {
          inputProps.onClick?.(event);
          if (!event.defaultPrevented) {
            setFocusCalendarOnOpen(false);
            setCalendarOpen(true);
          }
        }}
        onBlur={(event) => {
          if (draft && !isValid) {
            event.currentTarget.setCustomValidity("Enter a valid date as DD/MM/YYYY within the allowed range.");
          }
        }}
        aria-invalid={draft !== "" && !isValid ? true : inputProps["aria-invalid"]}
        className={cn("pr-11", className)}
      />
      {name && (
        <input
          type="hidden"
          name={name}
          value={isValid ? parsedDraft : ""}
          disabled={disabled}
        />
      )}
      <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            disabled={disabled}
            aria-label="Choose date"
            onClick={() => setFocusCalendarOnOpen(true)}
            className="absolute right-1 top-1/2 h-8 w-8 -translate-y-1/2 p-0 text-slate-500 hover:text-slate-900"
          >
            <CalendarIcon size={16} aria-hidden="true" />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          container={portalContainer ?? undefined}
          className="w-auto p-0"
          align="start"
          onOpenAutoFocus={(event) => {
            if (!focusCalendarOnOpen) event.preventDefault();
          }}
        >
          <Calendar
            mode="single"
            locale={enGB}
            selected={selectedDate}
            defaultMonth={selectedDate}
            captionLayout={yearNavigation ? "dropdown-years" : undefined}
            disabled={(date) =>
              Boolean(
                (minDateValue && toIsoDate(date) < minDateValue) ||
                (maxDateValue && toIsoDate(date) > maxDateValue),
              )
            }
            onSelect={handleSelect}
            autoFocus={focusCalendarOnOpen}
          />
        </PopoverContent>
      </Popover>
    </span>
  );
}
