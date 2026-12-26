"use client";

import React from "react";
import { Minus, Plus } from "lucide-react";

export interface NumericInputProps {
  value: string | number | null | undefined;
  onChange: (value: string) => void;
  allowDecimal?: boolean;
  min?: number;
  max?: number;
  step?: number;
  suffix?: string;
  showSteppers?: boolean;
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  id?: string;
  name?: string;
  className?: string;
  ariaLabel?: string;
}

const ARABIC_INDIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";
const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";

function normalizeNumericRaw(raw: string, allowDecimal: boolean): string {
  let out = "";
  let hasDecimal = false;

  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];

    const arIdx = ARABIC_INDIC_DIGITS.indexOf(ch);
    if (arIdx !== -1) {
      out += String(arIdx);
      continue;
    }

    const faIdx = PERSIAN_DIGITS.indexOf(ch);
    if (faIdx !== -1) {
      out += String(faIdx);
      continue;
    }

    if (ch >= "0" && ch <= "9") {
      out += ch;
      continue;
    }

    if (allowDecimal && (ch === "." || ch === "," || ch === "٫")) {
      if (!hasDecimal) {
        out += out.length === 0 ? "0." : ".";
        hasDecimal = true;
      }
    }
  }

  // منع تعليق الصفر البادئ مثل "05" -> "5" مع الحفاظ على "0" و "0.5"
  if (out.length > 1 && out[0] === "0" && out[1] !== ".") {
    out = out.replace(/^0+(?=\d)/, "");
  }

  return out;
}

function formatSteppedNumber(num: number, step: number): string {
  const stepStr = String(step);
  const decimals = stepStr.includes(".") ? stepStr.split(".")[1].length : 0;
  return decimals > 0 ? Number(num.toFixed(decimals)).toString() : String(Math.round(num));
}

export const NumericInput: React.FC<NumericInputProps> = ({
  value,
  onChange,
  allowDecimal = false,
  min,
  max,
  step = 1,
  suffix,
  showSteppers = false,
  placeholder,
  disabled = false,
  required = false,
  id,
  name,
  className = "",
  ariaLabel,
}) => {
  const stringValue = value === null || value === undefined ? "" : String(value);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const cleaned = normalizeNumericRaw(e.target.value, allowDecimal);
    onChange(cleaned);
  };

  const handleBlur = () => {
    if (stringValue === "" || stringValue === ".") {
      if (stringValue === ".") onChange("");
      return;
    }

    const parsed = Number(stringValue);
    if (!Number.isFinite(parsed)) {
      onChange("");
      return;
    }

    let clamped = parsed;
    if (min !== undefined && clamped < min) clamped = min;
    if (max !== undefined && clamped > max) clamped = max;

    if (clamped !== parsed) {
      onChange(String(clamped));
    } else if (stringValue.endsWith(".")) {
      onChange(stringValue.slice(0, -1));
    }
  };

  const handleStep = (direction: 1 | -1) => {
    if (disabled) return;
    const current = Number(stringValue);
    const base = Number.isFinite(current) && stringValue !== "" ? current : min ?? 0;
    let next = base + direction * step;

    if (min !== undefined && next < min) next = min;
    if (max !== undefined && next > max) next = max;

    onChange(formatSteppedNumber(next, step));
  };

  const parsedForBounds = stringValue !== "" ? Number(stringValue) : NaN;
  const isAtMin = min !== undefined && Number.isFinite(parsedForBounds) && parsedForBounds <= min;
  const isAtMax = max !== undefined && Number.isFinite(parsedForBounds) && parsedForBounds >= max;

  return (
    <div
      className={`flex items-center rounded-xl bg-[#FAF5ED]/70 border border-stone-200 focus-within:border-[#4A0E17] focus-within:ring-2 focus-within:ring-[#4A0E17]/15 transition overflow-hidden ${
        disabled ? "opacity-60 cursor-not-allowed" : ""
      } ${className}`}
    >
      {showSteppers && (
        <button
          type="button"
          onClick={() => handleStep(-1)}
          disabled={disabled || isAtMin}
          aria-label="إنقاص القيمة"
          className="h-full px-2.5 py-2.5 text-stone-500 hover:text-[#4A0E17] hover:bg-[#4A0E17]/5 disabled:opacity-35 disabled:cursor-not-allowed border-l border-stone-200/80 transition cursor-pointer shrink-0"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
      )}

      <input
        id={id}
        name={name}
        type="text"
        inputMode={allowDecimal ? "decimal" : "numeric"}
        dir="ltr"
        autoComplete="off"
        value={stringValue}
        onChange={handleInputChange}
        onBlur={handleBlur}
        placeholder={placeholder}
        disabled={disabled}
        required={required}
        aria-label={ariaLabel}
        className="w-full min-w-0 bg-transparent px-3 py-2.5 text-xs font-mono font-bold tabular-nums text-stone-800 placeholder:text-stone-400 focus:outline-hidden disabled:cursor-not-allowed text-right"
      />

      {suffix && (
        <span className="px-2.5 py-1 mx-1.5 rounded-lg bg-[#4A0E17]/8 text-[#4A0E17] text-[10.5px] font-black shrink-0 select-none">
          {suffix}
        </span>
      )}

      {showSteppers && (
        <button
          type="button"
          onClick={() => handleStep(1)}
          disabled={disabled || isAtMax}
          aria-label="زيادة القيمة"
          className="h-full px-2.5 py-2.5 text-stone-500 hover:text-[#4A0E17] hover:bg-[#4A0E17]/5 disabled:opacity-35 disabled:cursor-not-allowed border-r border-stone-200/80 transition cursor-pointer shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
};
