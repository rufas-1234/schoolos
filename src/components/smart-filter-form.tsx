"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type FormHTMLAttributes, type ReactNode, type ChangeEvent, type SubmitEvent } from "react";
import { updateDependentFilterValues, type DependentFilterField } from "@/lib/filter-options";

type SmartFilterContextValue = {
  values: Record<string, string>;
  setValue: (name: string, value: string) => void;
  registerDependent: (
    name: string,
    dependsOn: string[],
    options: DependentFilterField["options"],
  ) => () => void;
};

const SmartFilterContext = createContext<SmartFilterContextValue | null>(null);

export function useSmartFilterContext() {
  return useContext(SmartFilterContext);
}

export function SmartFilterForm({
  children,
  className = "",
  onChange,
  onSubmit,
  ...props
}: FormHTMLAttributes<HTMLFormElement> & { children: ReactNode }) {
  const formRef = useRef<HTMLFormElement>(null);
  const timer = useRef<number | null>(null);
  const dependentFields = useRef(new Map<string, DependentFilterField>());
  const [values, setValues] = useState<Record<string, string>>({});
  const setValue = useCallback((name: string, value: string) => {
    setValues((current) => updateDependentFilterValues(
      current,
      name,
      value,
      [...dependentFields.current.values()],
    ));
  }, []);
  const registerDependent = useCallback((
    name: string,
    dependsOn: string[],
    options: DependentFilterField["options"],
  ) => {
    dependentFields.current.set(name, { name, dependsOn, options });
    return () => {
      dependentFields.current.delete(name);
    };
  }, []);
  const contextValue = { values, setValue, registerDependent };

  useEffect(() => () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
  }, []);

  useEffect(() => {
    const form = formRef.current;
    if (!form) return;
    const initialValues: Record<string, string> = {};
    for (const [name, value] of new FormData(form).entries()) {
      if (typeof value === "string") initialValues[name] = value;
    }
    setValues(initialValues);
  }, []);

  function handleChange(event: ChangeEvent<HTMLFormElement>) {
    onChange?.(event);
    const target = event.target;
    if (!(target instanceof HTMLInputElement || target instanceof HTMLSelectElement)) return;
    if (target.name) setValue(target.name, target.value);
    if (target.closest("[data-searchable-select-input]")) return;
    if (target.type === "hidden" || target.type === "submit" || target.type === "button") return;

    if (timer.current !== null) window.clearTimeout(timer.current);
    const delay = target instanceof HTMLInputElement && ["search", "text"].includes(target.type) ? 350 : 0;
    timer.current = window.setTimeout(() => formRef.current?.requestSubmit(), delay);
  }

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    if (timer.current !== null) window.clearTimeout(timer.current);
    onSubmit?.(event);
  }

  return (
    <SmartFilterContext.Provider value={contextValue}>
      <form {...props} className={`w-full min-w-0 [&>*]:min-w-0 ${className}`} ref={formRef} data-smart-filter="" onChange={handleChange} onSubmit={handleSubmit}>
        {children}
      </form>
    </SmartFilterContext.Provider>
  );
}
