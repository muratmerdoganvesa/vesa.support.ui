import React, { useMemo } from "react";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import timeGridPlugin from "@fullcalendar/timegrid";
import interactionPlugin from "@fullcalendar/interaction";
import CalendarRoot from "examples/Calendar/CalendarRoot";

interface Props {
  header?: {
    title?: string;
    date?: string;
  };
  [key: string]: any;
}

const VALID_CLASS_NAMES = new Set([
  "primary",
  "secondary",
  "info",
  "success",
  "warning",
  "error",
  "light",
  "dark",
]);

const CALENDAR_PLUGINS = [dayGridPlugin, timeGridPlugin, interactionPlugin];

const DEFAULT_VIEWS = {
  dayGridMonth: {
    titleFormat: { year: "numeric" as const, month: "long" as const },
    displayEventEnd: false,
  },
  dayGridWeek: {
    titleFormat: { year: "numeric" as const, month: "short" as const, day: "2-digit" as const },
    displayEventEnd: false,
  },
  timeGridWeek: {
    titleFormat: { year: "numeric" as const, month: "short" as const, day: "2-digit" as const },
    displayEventEnd: false,
    slotLabelFormat: {
      hour: "2-digit" as const,
      minute: "2-digit" as const,
    },
  },
};

const Calendar = React.memo(function Calendar({ header, events: rawEvents, ...rest }: Props): JSX.Element {
  const events = useMemo(() => {
    if (!rawEvents) return [];
    return rawEvents.map((el: any) => ({
      ...el,
      className: VALID_CLASS_NAMES.has(el.className) ? `event-${el.className}` : "event-info",
    }));
  }, [rawEvents]);

  return (
    <div className="flex h-auto flex-col overflow-visible rounded-xl border border-border/70 bg-card shadow-sm [&_.fc-toolbar]:rounded-none">
      {(header?.title || header?.date) && (
        <div className="shrink-0 px-5 pt-4 pb-1">
          {header?.title && (
            <h6 className="text-sm font-semibold capitalize leading-tight text-foreground">
              {header.title}
            </h6>
          )}
          {header?.date && (
            <p className="mt-0.5 text-xs text-muted-foreground">{header.date}</p>
          )}
        </div>
      )}

      <CalendarRoot ownerState={{ darkMode: false }} className="min-h-0 flex-1">
        <FullCalendar
          locale="tr"
          displayEventTime={true}
          displayEventEnd={true}
          fixedWeekCount={false}
          firstDay={1}
          weekNumbers={true}
          weekNumberCalculation="ISO"
          progressiveEventRendering={true}
          weekText="Hafta "
          lazyFetching={true}
          views={DEFAULT_VIEWS}
          nextDayThreshold="00:00:00"
          handleWindowResize={true}
          windowResizeDelay={100}
          {...rest}
          dayMaxEventRows={false}
          dayMaxEvents={false}
          height="auto"
          plugins={CALENDAR_PLUGINS}
          events={events}
        />
      </CalendarRoot>
    </div>
  );
});

export default Calendar;
