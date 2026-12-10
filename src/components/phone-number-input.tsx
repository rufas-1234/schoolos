"use client";

import { useId, useMemo, useState } from "react";
import { getCountries, getCountryCallingCode, parsePhoneNumber, type CountryCode } from "libphonenumber-js";
import { defaultPhoneCountry, getPhoneNumberHint, isPhoneNumberPossible } from "@/lib/phone-number-policy";

const countryNames = new Intl.DisplayNames(["en"], { type: "region" });
const eastAfricanCountryCodes: CountryCode[] = ["BI", "CD", "KE", "RW", "SO", "SS", "TZ", "UG"];
const countryOptions = getCountries()
  .filter((country) => eastAfricanCountryCodes.includes(country))
  .map((country) => ({
    code: country,
    name: countryNames.of(country) ?? country,
    callingCode: getCountryCallingCode(country),
  }))
  .sort((left, right) => left.name.localeCompare(right.name));

export function PhoneNumberInput({
  name,
  className,
  defaultValue = "",
  required = false,
  autoComplete = "tel",
}: {
  name: string;
  className: string;
  defaultValue?: string | null;
  required?: boolean;
  autoComplete?: string;
}) {
  const hintId = useId();
  const initialValue = useMemo(() => {
    const initial = defaultValue ?? "";
    try {
      const parsed = parsePhoneNumber(initial);
      if (parsed.country && eastAfricanCountryCodes.includes(parsed.country)) {
        return { country: parsed.country, national: parsed.nationalNumber };
      }
      if (parsed.country) return { country: defaultPhoneCountry, national: initial };
    } catch { /* A local or incomplete value uses the default country. */ }
    return { country: defaultPhoneCountry, national: initial };
  }, [defaultValue]);
  const [country, setCountry] = useState(initialValue.country);
  const [value, setValue] = useState(initialValue.national);
  const hasValue = value.trim().length > 0;
  const possible = isPhoneNumberPossible(value, country);
  const submittedValue = useMemo(() => {
    if (!value.trim()) return "";
    try {
      const parsed = parsePhoneNumber(value, country as CountryCode);
      return parsed.isValid() ? parsed.number : value.trim();
    } catch {
      return value.trim();
    }
  }, [country, value]);
  return (
    <>
      <input
        type="hidden"
        name={name}
        value={submittedValue}
      />
      <div className="grid gap-2 sm:grid-cols-[minmax(8rem,1fr)_minmax(0,2fr)]">
      <select
        aria-label="Phone country calling code"
        autoComplete="country-name"
        value={country}
        onChange={(event) => setCountry(event.target.value as CountryCode)}
        className={className}
      >
        {countryOptions.map((option) => (
          <option key={option.code} value={option.code}>
            {option.name} (+{option.callingCode})
          </option>
        ))}
      </select>
      <input
        type="tel"
        inputMode="tel"
        autoComplete={autoComplete}
        maxLength={40}
        required={required}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        aria-describedby={hasValue ? hintId : undefined}
        placeholder="Phone number"
        className={className}
      />
      </div>
      {hasValue && (
        <span id={hintId} aria-live="polite" className={`block text-xs ${!possible ? "text-rose-700" : "text-slate-500"}`}>
          {getPhoneNumberHint(value, country)}
        </span>
      )}
    </>
  );
}
