export const getCurrentDate = (): string => {
  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

export const formatDate = (date: string): string => {
  if (!date) return "";

  try {
    // Create date with timezone adjustment to avoid day shift
    const dateParts = date.split("T")[0].split("-");
    if (dateParts.length !== 3) return date;

    const year = parseInt(dateParts[0]);
    const month = parseInt(dateParts[1]) - 1; // JavaScript months are 0-indexed
    const day = parseInt(dateParts[2]);

    // Create date using local timezone
    const dateObj = new Date(year, month, day);

    // Format the date as YYYY-MM-DD
    const formattedYear = dateObj.getFullYear();
    const formattedMonth = String(dateObj.getMonth() + 1).padStart(2, "0");
    const formattedDay = String(dateObj.getDate()).padStart(2, "0");

    return `${formattedYear}-${formattedMonth}-${formattedDay}`;
  } catch (error) {
    console.error("Error formatting date:", error, date);
    return date;
  }
};

export  const getUserInitials = (firstName?: string, lastName?: string): string => {
  if (!firstName && !lastName) return "?";
  return `${firstName ? firstName.charAt(0).toUpperCase() : ""}${
    lastName ? lastName.charAt(0).toUpperCase() : ""
  }`;
};

export  const getDateRangeFromWeek = (
  week: number,
  year: number
): { startDate: string; endDate: string } => {
  // Create a date for Jan 1st of the given year
  const januaryFirst = new Date(year, 0, 1);

  // Get the day of the week (0-6, where 0 is Sunday)
  const dayOfWeek = januaryFirst.getDay();

  // Calculate days to add to get to the first day of week 1
  // According to ISO 8601, week 1 is the week with the first Thursday of the year
  // So if Jan 1st is a Friday (5), we need to go back to the previous Monday (-4 days)
  const daysToFirstMonday = dayOfWeek <= 4 ? 1 - dayOfWeek : 8 - dayOfWeek;

  // Start date is the first Monday of week 1, plus 7 days for each additional week
  const startDate = new Date(year, 0, 1 + daysToFirstMonday + (week - 1) * 7);

  // End date is 6 days after start date (for a full week)
  const endDate = new Date(startDate);
  endDate.setDate(startDate.getDate() + 6);

  // Format dates as YYYY-MM-DD
  const formatDate = (date: Date): string => {
    const yyyy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, "0");
    const dd = String(date.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  };

  return {
    startDate: formatDate(startDate),
    endDate: formatDate(endDate),
  };
};

export type CalendarMonth = { year: number; month: number };

const shiftCalendarMonth = (year: number, month: number, delta: number): CalendarMonth => {
  const date = new Date(year, month - 1 + delta, 1);
  return { year: date.getFullYear(), month: date.getMonth() + 1 };
};

// FullCalendar month grids include the leading and trailing days that complete a week.
// rangeEnd is exclusive, matching FullCalendar's datesSet end.
export const getMonthsCoveringRange = (rangeStart: Date, rangeEndExclusive: Date): CalendarMonth[] => {
  if (Number.isNaN(rangeStart.getTime()) || Number.isNaN(rangeEndExclusive.getTime())) return [];
  if (rangeEndExclusive.getTime() <= rangeStart.getTime()) return [];

  const months: CalendarMonth[] = [];
  const cursor = new Date(rangeStart.getFullYear(), rangeStart.getMonth(), 1);
  const lastVisibleDay = new Date(rangeEndExclusive.getTime() - 1);
  const lastMonth = new Date(lastVisibleDay.getFullYear(), lastVisibleDay.getMonth(), 1);

  while (cursor.getTime() <= lastMonth.getTime()) {
    months.push({ year: cursor.getFullYear(), month: cursor.getMonth() + 1 });
    cursor.setMonth(cursor.getMonth() + 1);
  }

  return months;
};

export const getFallbackVisibleMonths = (year?: number, month?: number): CalendarMonth[] => {
  const now = new Date();
  const baseYear = year != null && !Number.isNaN(year) ? year : now.getFullYear();
  const baseMonth = month != null && !Number.isNaN(month) ? month : now.getMonth() + 1;
  return [-1, 0, 1].map((delta) => shiftCalendarMonth(baseYear, baseMonth, delta));
};

/** Build a data URL once; keep raw base64 out of repeated template strings. */
export const toJpegDataUrl = (photo?: string | null): string | null => {
  if (!photo) return null;
  if (photo.startsWith("data:")) return photo;
  return `data:image/jpeg;base64,${photo}`;
};

export const stripUserPhoto = <T extends { photo?: string | null }>(user: T): T => {
  if (!user?.photo) return user;
  return { ...user, photo: undefined };
};

/** Move base64 photos into a lookup map and return users without photo payloads. */
export const collectAndStripUserPhotos = <T extends { id?: string | null; photo?: string | null }>(
  users: T[]
): { users: T[]; photos: Record<string, string> } => {
  const photos: Record<string, string> = {};
  const stripped = users.map((user) => {
    if (user?.id && user.photo) {
      const src = toJpegDataUrl(user.photo);
      if (src) photos[user.id] = src;
    }
    return stripUserPhoto(user);
  });
  return { users: stripped, photos };
};

export const PERCENTAGE_OPTIONS = [
  { id: 1, description: "%25", color: "#10B981" },
  { id: 2, description: "%50", color: "#EAB308" },
  { id: 3, description: "%75", color: "#F59E0B" },
  { id: 4, description: "%100", color: "#EF4444" },
] as const;

export const getTaskColor = (percentage: number | string | null | undefined): string => {
  const percentValue = Number(percentage);
  if (Number.isNaN(percentValue)) return "#4F46E5";
  if (percentValue < 25) return "#10B981";
  if (percentValue < 50) return "#EAB308";
  if (percentValue < 75) return "#F59E0B";
  if (percentValue <= 100) return "#EF4444";
  return "#4F46E5";
};

export const mapPercentageToDensity = (percentage: string | number | null | undefined): number => {
  const value = Number(percentage);
  if (!Number.isFinite(value) || value <= 0) return 0;
  if (value <= 25) return 1;
  if (value <= 50) return 2;
  if (value <= 99) return 3;
  return 4;
};

/** Returns ISO 8601 week number and ISO week-year for a given local date. */
export const getIsoWeekInfo = (date: Date = new Date()): { week: number; year: number } => {
  const local = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const dayNum = local.getDay() === 0 ? 7 : local.getDay();
  const thursday = new Date(local);
  thursday.setDate(local.getDate() + (4 - dayNum));
  const isoYear = thursday.getFullYear();
  // Jan 4 is always in ISO week 1 of isoYear.
  const jan4 = new Date(isoYear, 0, 4);
  const jan4DayNum = jan4.getDay() === 0 ? 7 : jan4.getDay();
  const week1Thursday = new Date(jan4);
  week1Thursday.setDate(jan4.getDate() + (4 - jan4DayNum));
  const diff = thursday.getTime() - week1Thursday.getTime();
  const week = 1 + Math.round(diff / (7 * 24 * 60 * 60 * 1000));
  return { week, year: isoYear };
};

/** Shifts an ISO week by `delta` weeks, rolling across 52/53-week years accurately. */
export const shiftIsoWeek = (
  week: number,
  year: number,
  delta: number
): { week: number; year: number } => {
  const { startDate } = getDateRangeFromWeek(week, year);
  const [y, m, d] = startDate.split("-").map(Number);
  const target = new Date(y, m - 1, d + delta * 7);
  return getIsoWeekInfo(target);
};

export type DayColumnKey =
  | "monday"
  | "tuesday"
  | "wednesday"
  | "thursday"
  | "friday"
  | "saturday"
  | "sunday";

export interface WeekDayColumn {
  key: DayColumnKey;
  label: string;
  shortLabel: string;
  dateLabel: string;
  isoDate: string;
  isWeekend: boolean;
  isToday: boolean;
}

const DAY_META: Array<{ key: DayColumnKey; label: string; shortLabel: string; isWeekend: boolean }> = [
  { key: "monday", label: "Pazartesi", shortLabel: "Pzt", isWeekend: false },
  { key: "tuesday", label: "Salı", shortLabel: "Sal", isWeekend: false },
  { key: "wednesday", label: "Çarşamba", shortLabel: "Çar", isWeekend: false },
  { key: "thursday", label: "Perşembe", shortLabel: "Per", isWeekend: false },
  { key: "friday", label: "Cuma", shortLabel: "Cum", isWeekend: false },
  { key: "saturday", label: "Cumartesi", shortLabel: "Cmt", isWeekend: true },
  { key: "sunday", label: "Pazar", shortLabel: "Paz", isWeekend: true },
];

const TR_MONTHS_SHORT = [
  "Oca", "Şub", "Mar", "Nis", "May", "Haz",
  "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara",
];

/** Builds the 7 day column headers with formatted dates and today indicator for an ISO week. */
export const getWeekDayDates = (
  week: number,
  year: number,
  todayStr: string = getCurrentDate()
): WeekDayColumn[] => {
  if (!week || !year || week < 1 || week > 53) {
    return DAY_META.map((meta) => ({
      ...meta,
      dateLabel: "",
      isoDate: "",
      isToday: false,
    }));
  }
  const { startDate } = getDateRangeFromWeek(week, year);
  const [y, m, d] = startDate.split("-").map(Number);

  return DAY_META.map((meta, index) => {
    const date = new Date(y, m - 1, d + index);
    const yyyy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, "0");
    const dd = String(date.getDate()).padStart(2, "0");
    const isoDate = `${yyyy}-${mm}-${dd}`;
    const dateLabel = `${date.getDate()} ${TR_MONTHS_SHORT[date.getMonth()]}`;
    return {
      ...meta,
      dateLabel,
      isoDate,
      isToday: isoDate === todayStr,
    };
  });
};

export interface IndexedLeavesAndHolidays<TLeave = any, THoliday = any> {
  holidayByDay: Map<string, THoliday>;
  leaveByEmailAndDay: Map<string, TLeave>;
}

/** Pre-indexes weekly holidays and employee leaves for O(1) table cell lookups. */
export const indexLeavesAndHolidays = <
  TLeave extends { dayOfWeek?: string | null; mail?: string | null },
  THoliday extends { dayOfWeek?: string | null }
>(data?: {
  leaves?: TLeave[] | null;
  holidays?: THoliday[] | null;
}): IndexedLeavesAndHolidays<TLeave, THoliday> => {
  const holidayByDay = new Map<string, THoliday>();
  const leaveByEmailAndDay = new Map<string, TLeave>();

  if (data?.holidays) {
    for (const holiday of data.holidays) {
      if (holiday?.dayOfWeek && !holidayByDay.has(holiday.dayOfWeek)) {
        holidayByDay.set(holiday.dayOfWeek, holiday);
      }
    }
  }

  if (data?.leaves) {
    for (const leave of data.leaves) {
      if (leave?.dayOfWeek && leave?.mail) {
        const key = `${leave.mail.toLowerCase()}|${leave.dayOfWeek}`;
        if (!leaveByEmailAndDay.has(key)) {
          leaveByEmailAndDay.set(key, leave);
        }
      }
    }
  }

  return { holidayByDay, leaveByEmailAndDay };
};
