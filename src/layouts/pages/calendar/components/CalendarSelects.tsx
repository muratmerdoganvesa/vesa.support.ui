import React, { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { cn } from "lib/utils";

export interface SelectOption {
  id?: string | number | null;
  [key: string]: any;
}

interface SearchableSelectProps<T extends SelectOption> {
  options: T[];
  value: T | null | undefined;
  onChange: (val: T | null) => void;
  getLabel: (item: T) => string;
  renderOption?: (item: T, selected: boolean) => React.ReactNode;
  placeholder?: string;
  label?: string;
  disabled?: boolean;
  icon?: React.ReactNode;
  dropdownDirection?: "down" | "up";
}

export function CalendarSearchableSelect<T extends SelectOption>({
  options,
  value,
  onChange,
  getLabel,
  renderOption,
  placeholder = "Seçiniz...",
  label,
  disabled = false,
  icon,
  dropdownDirection = "down",
}: SearchableSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setSearch("");
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        setSearch("");
      }
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [open]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return options;
    return options.filter((o) => getLabel(o).toLowerCase().includes(query));
  }, [options, search, getLabel]);

  const handleToggleOpen = () => {
    if (disabled) return;
    setOpen((prev) => !prev);
  };

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    onChange(null);
  };

  return (
    <div ref={containerRef} className="relative w-full">
      {label && (
        <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {label}
        </label>
      )}
      <div
        className={cn(
          "flex h-9 w-full items-center justify-between gap-1 rounded-lg border bg-background px-3 text-sm transition-all",
          disabled
            ? "cursor-not-allowed border-border/40 bg-muted/40 text-muted-foreground"
            : "border-border/70 hover:border-border focus-within:border-indigo-400 focus-within:ring-2 focus-within:ring-indigo-100 dark:focus-within:ring-indigo-950"
        )}
      >
        <button
          type="button"
          disabled={disabled}
          aria-expanded={open}
          aria-haspopup="listbox"
          onClick={handleToggleOpen}
          className={cn(
            "flex min-w-0 flex-1 items-center gap-2 text-left focus:outline-none",
            disabled ? "cursor-not-allowed" : "cursor-pointer"
          )}
        >
          {icon && <span className="shrink-0 text-muted-foreground">{icon}</span>}
          <span
            className={cn(
              "truncate",
              value ? "text-sm text-foreground" : "text-xs text-muted-foreground"
            )}
          >
            {value ? getLabel(value) : placeholder}
          </span>
        </button>

        <div className="flex shrink-0 items-center gap-1">
          {value && !disabled && (
            <button
              type="button"
              onClick={handleClear}
              aria-label="Seçimi temizle"
              className="rounded p-0.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <X className="size-3" aria-hidden />
            </button>
          )}
          <button
            type="button"
            disabled={disabled}
            tabIndex={-1}
            aria-label={open ? "Listeyi kapat" : "Listeyi aç"}
            onClick={handleToggleOpen}
            className="text-muted-foreground focus:outline-none"
          >
            <ChevronDown
              className={cn("size-3.5 transition-transform", open && "rotate-180")}
              aria-hidden
            />
          </button>
        </div>
      </div>

      {open && !disabled && (
        <div
          role="listbox"
          className={cn(
            "absolute z-50 w-full overflow-hidden rounded-lg border border-border bg-popover text-popover-foreground shadow-lg",
            dropdownDirection === "up" ? "bottom-full mb-1" : "top-full mt-1"
          )}
        >
          <div className="border-b border-border/60 p-2">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
                aria-hidden
              />
              <input
                autoFocus
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Ara..."
                aria-label="Seçeneklerde ara"
                className="h-8 w-full rounded-md border border-border/70 bg-background pl-8 pr-3 text-xs text-foreground placeholder:text-muted-foreground focus:border-indigo-400 focus:outline-none focus:ring-1 focus:ring-indigo-300"
              />
            </div>
          </div>
          <ul className="max-h-48 overflow-y-auto py-1">
            {filtered.length === 0 ? (
              <li className="px-3 py-4 text-center text-xs text-muted-foreground">
                Sonuç bulunamadı
              </li>
            ) : (
              filtered.map((opt, idx) => {
                const selected = value?.id != null && value.id === opt.id;
                return (
                  <li key={opt.id ?? idx} role="option" aria-selected={selected}>
                    <button
                      type="button"
                      onClick={() => {
                        onChange(opt);
                        setOpen(false);
                        setSearch("");
                      }}
                      className={cn(
                        "flex w-full items-center gap-2 px-3 py-2 text-left text-xs transition-colors",
                        selected
                          ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
                          : "text-foreground hover:bg-accent"
                      )}
                    >
                      {renderOption ? (
                        renderOption(opt, selected)
                      ) : (
                        <>
                          {selected && <Check className="size-3 shrink-0" aria-hidden />}
                          <span className="truncate">{getLabel(opt)}</span>
                        </>
                      )}
                    </button>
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

interface MultiSelectFieldProps<T extends SelectOption> {
  options: T[];
  value: T[];
  onChange: (items: T[]) => void;
  getLabel: (item: T) => string;
  getSearchText?: (item: T) => string;
  renderOption?: (item: T, selected: boolean) => React.ReactNode;
  renderChip?: (item: T, onRemove: () => void) => React.ReactNode;
  placeholder?: string;
  searchPlaceholder?: string;
  label?: string;
  disabled?: boolean;
  icon?: React.ReactNode;
  showClearFooter?: boolean;
}

export function CalendarMultiSelect<T extends SelectOption>({
  options,
  value,
  onChange,
  getLabel,
  getSearchText,
  renderOption,
  renderChip,
  placeholder = "Seçiniz...",
  searchPlaceholder = "Ara...",
  label,
  disabled = false,
  icon,
  showClearFooter = false,
}: MultiSelectFieldProps<T>) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setSearch("");
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        setSearch("");
      }
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [open]);

  const selectedIds = useMemo(() => new Set(value.map((v) => v.id)), [value]);

  const handleToggle = (opt: T) => {
    if (selectedIds.has(opt.id)) {
      onChange(value.filter((v) => v.id !== opt.id));
    } else {
      onChange([...value, opt]);
    }
  };

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return options;
    return options.filter((o) => {
      const target = getSearchText ? getSearchText(o) : getLabel(o);
      return target.toLowerCase().includes(query);
    });
  }, [options, search, getLabel, getSearchText]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      setOpen((prev) => !prev);
    }
  };

  return (
    <div ref={containerRef} className="relative w-full">
      {label && (
        <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {label}
        </label>
      )}

      <div
        role="combobox"
        aria-expanded={open}
        aria-disabled={disabled}
        tabIndex={disabled ? -1 : 0}
        onClick={() => !disabled && setOpen((prev) => !prev)}
        onKeyDown={handleKeyDown}
        className={cn(
          "flex min-h-9 w-full flex-wrap items-center gap-1.5 rounded-lg border bg-background px-3 py-1.5 text-sm transition-all focus:outline-none",
          disabled
            ? "cursor-not-allowed border-border/40 bg-muted/40"
            : "cursor-pointer border-border/70 hover:border-border focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 dark:focus:ring-indigo-950"
        )}
      >
        {icon && value.length === 0 && (
          <span className="shrink-0 text-muted-foreground">{icon}</span>
        )}
        {value.length === 0 ? (
          <span className="text-xs text-muted-foreground">{placeholder}</span>
        ) : (
          value.map((item, i) =>
            renderChip ? (
              <React.Fragment key={item.id ?? i}>
                {renderChip(item, () => onChange(value.filter((v) => v.id !== item.id)))}
              </React.Fragment>
            ) : (
              <span
                key={item.id ?? i}
                className="inline-flex items-center gap-1 rounded-md border border-indigo-200/70 bg-indigo-50 px-2 py-0.5 text-xs text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300"
              >
                {getLabel(item)}
                {!disabled && (
                  <button
                    type="button"
                    aria-label={`${getLabel(item)} seçimini kaldır`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onChange(value.filter((v) => v.id !== item.id));
                    }}
                    className="text-indigo-400 hover:text-indigo-600 dark:hover:text-indigo-200"
                  >
                    <X className="size-2.5" aria-hidden />
                  </button>
                )}
              </span>
            )
          )
        )}
        <ChevronDown
          className={cn(
            "ml-auto size-3.5 shrink-0 text-muted-foreground transition-transform",
            open && "rotate-180"
          )}
          aria-hidden
        />
      </div>

      {open && !disabled && (
        <div
          role="listbox"
          aria-multiselectable="true"
          className="absolute top-full z-50 mt-1 w-full overflow-hidden rounded-lg border border-border bg-popover text-popover-foreground shadow-lg"
        >
          <div className="border-b border-border/60 p-2">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
                aria-hidden
              />
              <input
                autoFocus
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
                className="h-8 w-full rounded-md border border-border/70 bg-background pl-8 pr-3 text-xs text-foreground placeholder:text-muted-foreground focus:border-indigo-400 focus:outline-none focus:ring-1 focus:ring-indigo-300"
              />
            </div>
          </div>
          <ul className="max-h-52 overflow-y-auto py-1">
            {filtered.length === 0 ? (
              <li className="px-3 py-4 text-center text-xs text-muted-foreground">
                Sonuç bulunamadı
              </li>
            ) : (
              filtered.map((opt, idx) => {
                const selected = selectedIds.has(opt.id);
                return (
                  <li key={opt.id ?? idx} role="option" aria-selected={selected}>
                    <button
                      type="button"
                      onClick={() => handleToggle(opt)}
                      className={cn(
                        "flex w-full items-center gap-2 px-3 py-2 text-left text-xs transition-colors",
                        selected
                          ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
                          : "text-foreground hover:bg-accent"
                      )}
                    >
                      <span
                        className={cn(
                          "flex size-3.5 shrink-0 items-center justify-center rounded border transition-colors",
                          selected
                            ? "border-indigo-600 bg-indigo-600"
                            : "border-border bg-background"
                        )}
                      >
                        {selected && <Check className="size-2.5 text-white" aria-hidden />}
                      </span>
                      {renderOption ? renderOption(opt, selected) : <span>{getLabel(opt)}</span>}
                    </button>
                  </li>
                );
              })
            )}
          </ul>
          {showClearFooter && value.length > 0 && (
            <div className="flex items-center justify-between border-t border-border/60 bg-muted/40 px-3 py-2">
              <span className="text-xs text-muted-foreground">{value.length} seçili</span>
              <button
                type="button"
                onClick={() => onChange([])}
                className="text-xs font-medium text-red-500 hover:text-red-700"
              >
                Temizle
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
