import React, { useState, useRef, useEffect, useMemo } from "react";
import { ChevronDown, Search, Check } from "lucide-react";

export interface CustomSelectOption {
  value: string;
  label: string;
}

interface CustomSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: (string | CustomSelectOption)[];
  placeholder?: string;
  className?: string;
  accentColor?: "orange" | "red";
  disabled?: boolean;
  searchable?: boolean;
}

export default function CustomSelect({
  value,
  onChange,
  options,
  placeholder = "Select an Option",
  className = "",
  accentColor = "orange",
  disabled = false,
  searchable,
}: CustomSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [openUpward, setOpenUpward] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  // Normalize options
  const normalizedOptions = useMemo<CustomSelectOption[]>(() => {
    return options.map(opt =>
      typeof opt === "string" ? { value: opt, label: opt || placeholder } : opt
    );
  }, [options, placeholder]);

  // Determine if search should be enabled (explicitly requested or list has > 8 options)
  const isSearchEnabled = searchable ?? normalizedOptions.length > 8;

  // Filter options based on search term
  const filteredOptions = useMemo(() => {
    if (!searchTerm.trim()) return normalizedOptions;
    const term = searchTerm.toLowerCase();
    return normalizedOptions.filter(
      opt =>
        opt.label.toLowerCase().includes(term) ||
        opt.value.toLowerCase().includes(term)
    );
  }, [normalizedOptions, searchTerm]);

  // Detect whether to open upward or downward
  const checkPosition = () => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    // If less than 240px below and more space above, open upward
    setOpenUpward(spaceBelow < 240 && spaceAbove > spaceBelow);
  };

  const handleToggle = () => {
    if (disabled) return;
    if (!isOpen) {
      checkPosition();
      setIsOpen(true);
      setSearchTerm("");
      setTimeout(() => {
        searchInputRef.current?.focus();
      }, 50);
    } else {
      setIsOpen(false);
      setSearchTerm("");
    }
  };

  // Close on click outside
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
        setSearchTerm("");
      }
    };
    if (isOpen) {
      document.addEventListener("mousedown", handleOutsideClick);
    }
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
    };
  }, [isOpen]);

  // Close on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        setIsOpen(false);
        setSearchTerm("");
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen]);

  const selectedOption = normalizedOptions.find(opt => opt.value === value);
  const displayLabel = selectedOption
    ? selectedOption.label
    : value || placeholder;

  const activeHoverBg =
    accentColor === "red"
      ? "hover:bg-[#d9534f] hover:text-white"
      : "hover:bg-[#e85d04] hover:text-white";

  const selectedBg =
    accentColor === "red"
      ? "bg-red-50 text-[#d9534f] font-semibold"
      : "bg-orange-50 text-[#e85d04] font-semibold";

  const borderColor =
    accentColor === "red"
      ? "focus:border-[#d9534f] focus:ring-1 focus:ring-[#d9534f]/30"
      : "focus:border-[#e85d04] focus:ring-1 focus:ring-[#e85d04]/30";

  return (
    <div
      ref={containerRef}
      className={`relative w-full ${isOpen ? "z-50" : "z-10"}`}
    >
      {/* Trigger Button */}
      <button
        type="button"
        disabled={disabled}
        onClick={handleToggle}
        className={`w-full border rounded px-3 py-1.5 text-xs text-left bg-white text-gray-800 flex items-center justify-between transition-colors border-gray-300 ${borderColor} ${
          disabled ? "opacity-50 cursor-not-allowed bg-gray-50" : "cursor-pointer"
        } ${className}`}
      >
        <span
          className={`truncate block ${
            !value ? "text-gray-500" : "text-gray-900 font-semibold"
          }`}
        >
          {displayLabel}
        </span>
        <ChevronDown
          size={14}
          className={`text-gray-500 shrink-0 ml-1.5 transition-transform duration-150 ${
            isOpen ? "rotate-180" : ""
          }`}
        />
      </button>

      {/* Dropdown Menu Container */}
      {isOpen && (
        <div
          className={`absolute left-0 right-0 w-full bg-white border border-gray-300 rounded shadow-2xl z-50 overflow-hidden ${
            openUpward ? "bottom-full mb-1" : "top-full mt-1"
          }`}
          style={{ minWidth: "100%" }}
        >
          {/* Optional Search Input */}
          {isSearchEnabled && (
            <div className="p-1.5 border-b border-gray-200 bg-gray-50 flex items-center gap-1.5 sticky top-0 z-10">
              <Search size={12} className="text-gray-400 ml-1 shrink-0" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                placeholder="Search..."
                className="w-full bg-white border border-gray-200 rounded px-2 py-1 text-xs text-gray-800 placeholder-gray-400 focus:outline-none focus:border-[#e85d04]"
              />
            </div>
          )}

          {/* Options List */}
          <ul
            ref={listRef}
            className="max-h-52 overflow-y-auto divide-y divide-gray-100 py-0.5 text-xs"
          >
            {filteredOptions.length === 0 ? (
              <li className="px-3 py-2 text-gray-400 italic text-center text-xs">
                No matching options
              </li>
            ) : (
              filteredOptions.map((opt, idx) => {
                const isSelected = opt.value === value;
                return (
                  <li
                    key={`${opt.value}-${idx}`}
                    onClick={() => {
                      onChange(opt.value);
                      setIsOpen(false);
                      setSearchTerm("");
                    }}
                    className={`px-3 py-1.5 cursor-pointer flex items-center justify-between text-xs transition-colors ${
                      isSelected ? selectedBg : "text-gray-700"
                    } ${activeHoverBg}`}
                  >
                    <span className="truncate">{opt.label}</span>
                    {isSelected && (
                      <Check size={13} className="shrink-0 ml-2" />
                    )}
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}
    </div>
  );
}

