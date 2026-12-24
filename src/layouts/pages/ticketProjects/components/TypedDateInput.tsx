import { useEffect, useState, type ChangeEvent } from "react";
import { format, isValid, parse } from "date-fns";
import { tr } from "date-fns/locale";
import { CalendarDays } from "lucide-react";

import { Button } from "components/ui/button";
import { Calendar } from "components/ui/calendar";
import { Input } from "components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "components/ui/popover";
import { cn } from "lib/utils";

const DISPLAY_FORMAT = "dd.MM.yyyy";
const ISO_FORMAT = "yyyy-MM-dd";

const isoToDisplay = (iso?: string | null): string => {
  if (!iso) return "";
  const parsed = parse(iso.slice(0, 10), ISO_FORMAT, new Date());
  if (!isValid(parsed)) return "";
  return format(parsed, DISPLAY_FORMAT);
};

const displayToIso = (display: string): string | null => {
  const trimmed = display.trim();
  if (!trimmed) return null;
  const parsed = parse(trimmed, DISPLAY_FORMAT, new Date());
  if (!isValid(parsed)) return null;
  if (format(parsed, DISPLAY_FORMAT) !== trimmed) return null;
  return format(parsed, ISO_FORMAT);
};

const formatDigitsAsDisplay = (digits: string): string => {
  const d = digits.slice(0, 8);
  const day = d.slice(0, 2);
  const month = d.slice(2, 4);
  const year = d.slice(4, 8);
  if (d.length <= 2) return day;
  if (d.length <= 4) return `${day}.${month}`;
  return `${day}.${month}.${year}`;
};

type TypedDateInputProps = {
  id: string;
  value?: string | null;
  min?: string | null;
  onChange: (isoDate: string | null) => void;
  "aria-label": string;
  className?: string;
};

/**
 * Text date input (gg.aa.yyyy) that stays stable while typing.
 * Native type="date" resets mid-year entry under React; this avoids that.
 */
const TypedDateInput = ({
  id,
  value,
  min,
  onChange,
  "aria-label": ariaLabel,
  className,
}: TypedDateInputProps) => {
  const [text, setText] = useState(() => isoToDisplay(value));
  const [focused, setFocused] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);

  useEffect(() => {
    if (focused) return;
    setText(isoToDisplay(value));
  }, [value, focused]);

  const selectedDate = (() => {
    if (!value) return undefined;
    const parsed = parse(value.slice(0, 10), ISO_FORMAT, new Date());
    return isValid(parsed) ? parsed : undefined;
  })();

  const minDate = (() => {
    if (!min) return undefined;
    const parsed = parse(min.slice(0, 10), ISO_FORMAT, new Date());
    return isValid(parsed) ? parsed : undefined;
  })();

  const commitText = (nextText: string) => {
    const digits = nextText.replace(/\D/g, "").slice(0, 8);
    const formatted = formatDigitsAsDisplay(digits);
    setText(formatted);

    if (digits.length === 0) {
      onChange(null);
      return;
    }

    if (digits.length === 8) {
      const iso = displayToIso(formatted);
      if (!iso) return;
      if (min && iso < min.slice(0, 10)) return;
      onChange(iso);
    }
  };

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(raw)) {
      const iso = raw.slice(0, 10);
      setText(isoToDisplay(iso));
      onChange(iso);
      return;
    }
    commitText(raw);
  };

  const handleBlur = () => {
    setFocused(false);
    if (!text.trim()) {
      onChange(null);
      setText("");
      return;
    }
    const iso = displayToIso(text);
    if (!iso) {
      setText(isoToDisplay(value));
      return;
    }
    if (min && iso < min.slice(0, 10)) {
      setText(isoToDisplay(value));
      return;
    }
    onChange(iso);
    setText(isoToDisplay(iso));
  };

  const handleSelectDay = (day: Date | undefined) => {
    if (!day) {
      onChange(null);
      setText("");
      setCalendarOpen(false);
      return;
    }
    const iso = format(day, ISO_FORMAT);
    onChange(iso);
    setText(format(day, DISPLAY_FORMAT));
    setCalendarOpen(false);
  };

  return (
    <div className={cn("flex gap-1.5", className)}>
      <Input
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        placeholder="gg.aa.yyyy"
        value={text}
        onFocus={() => setFocused(true)}
        onBlur={handleBlur}
        onChange={handleChange}
        aria-label={ariaLabel}
        className="min-w-0 flex-1"
      />
      <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="size-8 shrink-0"
            aria-label={`${ariaLabel} takviminden seç`}
          >
            <CalendarDays className="size-4 opacity-70" aria-hidden />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="end">
          <Calendar
            mode="single"
            selected={selectedDate}
            onSelect={handleSelectDay}
            disabled={minDate ? { before: minDate } : undefined}
            defaultMonth={selectedDate ?? minDate}
            locale={tr}
          />
        </PopoverContent>
      </Popover>
    </div>
  );
};

export default TypedDateInput;
