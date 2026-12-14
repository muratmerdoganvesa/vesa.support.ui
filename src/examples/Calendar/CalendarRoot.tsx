import React from "react";
import { cn } from "lib/utils";
import "./CalendarRoot.css";

interface CalendarRootProps {
  children: React.ReactNode;
  ownerState?: { darkMode?: boolean };
  className?: string;
  /** MUI Box spacing props accepted but ignored (replaced by Tailwind) */
  p?: any;
  px?: any;
  py?: any;
  pt?: any;
  pb?: any;
  [key: string]: any;
}

export default function CalendarRoot({
  children,
  ownerState,
  className,
  p,
  px,
  py,
  pt,
  pb,
  ...rest
}: CalendarRootProps) {
  const darkMode = ownerState?.darkMode ?? false;

  return (
    <div
      className={cn("fc-calendar-root h-full", darkMode && "fc-calendar-dark", className)}
      {...rest}
    >
      {children}
    </div>
  );
}
