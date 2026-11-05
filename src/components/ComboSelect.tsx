import React, { useState, useRef, useEffect, KeyboardEvent, useMemo } from "react";
import { ChevronDown, X, Check } from "lucide-react";

export interface ComboOption {
  value: string;
  label?: string;
  sublabel?: string;
}

interface Props {
  value: string;
  onChange: (value: string) => void;
  options: (string | ComboOption)[];
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  allowCustom?: boolean;
}

export default function ComboSelect({
  value,
  onChange,
  options,
  placeholder = "Select or type...",
  className = "",
  disabled = false,
  allowCustom = false,
}: Props) {
  const [open,    setOpen]    = useState(false);
  const [query,   setQuery]   = useState("");
  const [focused, setFocused] = useState(-1);

  const inputRef     = useRef<HTMLInputElement>(null);
  const listRef      = useRef<HTMLUListElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Normalize options to ComboOption format
  const normalizedOptions = useMemo<ComboOption[]>(() => {
    return options.map(opt =>
      typeof opt === "string" ? { value: opt, label: opt } : opt
    );
  }, [options]);

  // Filter options by query
  const filtered = useMemo(() => {
    if (!query.trim()) return normalizedOptions;
    const q = query.toLowerCase();
    return normalizedOptions.filter(o =>
      o.value.toLowerCase().includes(q) ||
      (o.label && o.label.toLowerCase().includes(q)) ||
      (o.sublabel && o.sublabel.toLowerCase().includes(q))
    );
  }, [query, normalizedOptions]);

  // Close on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        if (allowCustom && query.trim()) {
          onChange(query.trim());
        }
        setOpen(false);
        setQuery("");
        setFocused(-1);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [allowCustom, query, onChange]);

  // Scroll focused item into view
  useEffect(() => {
    if (focused >= 0 && listRef.current) {
      const item = listRef.current.children[focused] as HTMLElement;
      item?.scrollIntoView({ block: "nearest" });
    }
  }, [focused]);

  const select = (optVal: string) => {
    onChange(optVal);
    setOpen(false);
    setQuery("");
    setFocused(-1);
    inputRef.current?.blur();
  };

  const clear = (e: React.MouseEvent) => {
    e.stopPropagation();
    onChange("");
    setQuery("");
    inputRef.current?.focus();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!open) { setOpen(true); return; }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setFocused(f => Math.min(f + 1, filtered.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setFocused(f => Math.max(f - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (focused >= 0 && filtered[focused]) {
        select(filtered[focused].value);
      } else if (filtered.length === 1) {
        select(filtered[0].value);
      } else if (allowCustom && query.trim()) {
        select(query.trim());
      }
    } else if (e.key === "Escape") {
      setOpen(false);
      setQuery("");
      setFocused(-1);
    }
  };

  // Find label for currently selected value
  const selectedMatch = normalizedOptions.find(o => o.value === value);
  const displayLabel = selectedMatch ? (selectedMatch.label || selectedMatch.value) : value;
  const displayValue = open ? query : displayLabel;

  const base = `w-full bg-white border border-gray-300 rounded-lg px-3.5 py-2 text-sm text-text-primary
    shadow-sm focus:outline-none focus:ring-2 focus:ring-brand-orange/20 focus:border-brand-orange
    transition-all ${disabled ? "opacity-50 cursor-not-allowed bg-surface-muted" : "cursor-text"} ${className}`;

  const isExactMatch = normalizedOptions.some(
    o => o.value.toLowerCase() === query.trim().toLowerCase() ||
         (o.label && o.label.toLowerCase() === query.trim().toLowerCase())
  );

  return (
    <div ref={containerRef} className={`relative ${open ? "z-50" : "z-10"}`}>
      {/* Input Field */}
      <div className="relative">
        <input
          ref={inputRef}
          type="text"
          value={displayValue}
          placeholder={open && displayLabel ? displayLabel : placeholder}
          disabled={disabled}
          className={`${base} pr-16`}
          onChange={e => {
            setQuery(e.target.value);
            setOpen(true);
            setFocused(-1);
          }}
          onFocus={() => {
            setOpen(true);
            setQuery("");
          }}
          onKeyDown={handleKeyDown}
          autoComplete="off"
        />

        {/* Clear button */}
        {value && !disabled && (
          <button
            type="button"
            onClick={clear}
            className="absolute right-8 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary transition-colors p-1 rounded-full hover:bg-surface-muted"
            tabIndex={-1}
            title="Clear selection"
          >
            <X size={13} />
          </button>
        )}

        {/* Chevron Dropdown Trigger */}
        <button
          type="button"
          onClick={() => {
            if (!disabled) {
              setOpen(v => !v);
              if (!open) inputRef.current?.focus();
            }
          }}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-muted hover:text-brand-orange transition-colors p-1 rounded-md"
          tabIndex={-1}
        >
          <ChevronDown
            size={15}
            className={`transition-transform duration-200 ${open ? "rotate-180 text-brand-orange" : ""}`}
          />
        </button>
      </div>

      {/* Modern Floating Dropdown list */}
      {open && !disabled && (
        <ul
          ref={listRef}
          className="absolute z-50 left-0 right-0 top-full mt-1.5 bg-white border border-gray-300 rounded-xl shadow-xl max-h-60 overflow-y-auto py-1 divide-y divide-gray-50/80 ring-1 ring-black/5"
        >
          {filtered.length === 0 ? (
            <li className="px-4 py-3 text-xs text-text-muted italic flex items-center justify-between">
              <span>No options match "{query}"</span>
            </li>
          ) : (
            filtered.map((opt, idx) => {
              const isSelected = opt.value === value;
              const isFocused = idx === focused;
              return (
                <li
                  key={opt.value + "_" + idx}
                  onMouseDown={e => { e.preventDefault(); select(opt.value); }}
                  onMouseEnter={() => setFocused(idx)}
                  className={`px-3.5 py-2.5 text-sm cursor-pointer transition-colors flex items-center justify-between
                    ${isFocused ? "bg-orange-50/80 text-brand-orange" : isSelected ? "bg-orange-50/40 text-text-primary font-medium" : "text-text-primary hover:bg-surface-muted"}
                  `}
                >
                  <div className="flex flex-col min-w-0 pr-2">
                    <span className={`truncate text-sm ${isSelected ? "font-semibold text-brand-orange" : ""}`}>
                      {opt.label || opt.value}
                    </span>
                    {opt.sublabel && (
                      <span className="text-[11px] text-text-muted truncate mt-0.5 font-normal">
                        {opt.sublabel}
                      </span>
                    )}
                  </div>
                  {isSelected && (
                    <Check size={14} className="text-brand-orange flex-shrink-0" />
                  )}
                </li>
              );
            })
          )}

          {/* Allow custom entry option */}
          {allowCustom && query.trim() && !isExactMatch && (
            <li
              onMouseDown={e => { e.preventDefault(); select(query.trim()); }}
              className="px-3.5 py-2.5 text-xs text-brand-orange font-semibold hover:bg-orange-50 cursor-pointer bg-orange-50/30 flex items-center gap-2 border-t border-border"
            >
              <span className="w-4 h-4 rounded-full bg-brand-orange text-white flex items-center justify-center text-[10px] font-bold leading-none">+</span>
              <span>Use custom: &ldquo;{query.trim()}&rdquo;</span>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
