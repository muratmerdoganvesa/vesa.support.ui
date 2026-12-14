import {
  TicketDepartmensListDto,
  UserApp,
  UserCalendarApi,
} from "api/generated";
import getConfiguration from "confiuration";
import { useBusy } from "layouts/pages/hooks/useBusy";
import { useAlert } from "layouts/pages/hooks/useAlert";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  collectAndStripUserPhotos,
  getDateRangeFromWeek,
  getUserInitials,
  PERCENTAGE_OPTIONS,
} from "../../utils/utils";
import {
  BarChart2,
  Building2,
  Calendar,
  CalendarRange,
  ChevronDown,
  ChevronUp,
  Info,
  Percent,
  RefreshCw,
  SlidersHorizontal,
  User,
  Users,
  X,
} from "lucide-react";
import { Button } from "components/ui/button";
import { cn } from "lib/utils";
import { CalendarMultiSelect, CalendarSearchableSelect } from "../CalendarSelects";

export interface filterData {
  selectedUsers: UserApp[];
  selectedDepartmentForm: string;
  selectedLevelForm: number | null;
  week: string;
  year: string;
  selectedDays: number[];
  selectedPercentage: number[];
  showAll: boolean;
  startDate?: string;
  endDate?: string;
}

interface FilterCalendarProps {
  initialWeek?: number;
  initialYear?: number;
  hasPerm: boolean;
  isManager: boolean;
  authReady: boolean;
  departmentData: TicketDepartmensListDto[];
  levelData: any[];
  userDepartment: TicketDepartmensListDto | null;
  onFilterApply?: (filterData: filterData) => void;
}

const DAY_OPTIONS = [
  { id: 0, description: "Pazartesi" },
  { id: 1, description: "Salı" },
  { id: 2, description: "Çarşamba" },
  { id: 3, description: "Perşembe" },
  { id: 4, description: "Cuma" },
  { id: 5, description: "Cumartesi" },
  { id: 6, description: "Pazar" },
];

const FieldLabel = ({
  children,
  icon,
}: {
  children: React.ReactNode;
  icon?: React.ReactNode;
}) => (
  <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
    {icon && <span className="text-muted-foreground/80">{icon}</span>}
    {children}
  </label>
);

const StatRow = ({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) => (
  <div className="flex items-start gap-2 text-xs text-muted-foreground">
    <span className="mt-0.5 shrink-0 text-indigo-500">{icon}</span>
    <span>
      {label}: <strong className="font-semibold text-foreground">{value}</strong>
    </span>
  </div>
);

function FilterCalendar({
  initialWeek,
  initialYear,
  hasPerm,
  isManager,
  authReady,
  departmentData,
  levelData,
  userDepartment,
  onFilterApply,
}: FilterCalendarProps) {
  const dispatchBusy = useBusy();
  const dispatchAlert = useAlert();
  const hasInitialAppliedRef = useRef(false);

  const [selectedDepartment, setSelectedDepartment] = useState<TicketDepartmensListDto | null>(null);
  const [showFilter, setShowFilter] = useState(false);
  const [selectedLevel, setSelectedLevel] = useState<any | null>(null);
  const [teamUsers, setTeamUsers] = useState<UserApp[]>([]);
  const [userPhotoById, setUserPhotoById] = useState<Record<string, string>>({});
  const [formData, setFormData] = useState<filterData>({
    selectedUsers: [],
    selectedDepartmentForm: "",
    selectedLevelForm: null,
    week: initialWeek ? initialWeek.toString() : "",
    year: initialYear ? initialYear.toString() : new Date().getFullYear().toString(),
    selectedDays: [],
    selectedPercentage: [],
    showAll: false,
  });

  // Sync department for non-admin users once bootstrap resolves
  useEffect(() => {
    if (authReady && !hasPerm && userDepartment) {
      setSelectedDepartment(userDepartment);
    }
  }, [authReady, hasPerm, userDepartment]);

  // Keep week/year synced when parent changes week via quick navigation
  useEffect(() => {
    setFormData((prev) => ({
      ...prev,
      week: initialWeek ? initialWeek.toString() : prev.week,
      year: initialYear ? initialYear.toString() : prev.year,
      selectedDepartmentForm: selectedDepartment?.id ?? prev.selectedDepartmentForm,
    }));
  }, [initialWeek, initialYear, selectedDepartment]);

  // Fetch team users when department or level changes
  useEffect(() => {
    let cancelled = false;

    const fetchTeamUsers = async () => {
      if (!selectedDepartment && !selectedLevel) {
        setTeamUsers([]);
        return;
      }
      try {
        dispatchBusy({ isBusy: true });
        const conf = getConfiguration();
        const api = new UserCalendarApi(conf);
        const response = await api.apiUserCalendarGetUsersByDepartmentAndLevelGet(
          selectedDepartment?.id,
          selectedLevel?.id
        );
        if (cancelled) return;
        const { users: lightUsers, photos } = collectAndStripUserPhotos(response.data ?? []);
        if (Object.keys(photos).length > 0) {
          setUserPhotoById((prev) => ({ ...prev, ...photos }));
        }
        setTeamUsers(lightUsers);
        if (!hasPerm) {
          setFormData((prev) => ({ ...prev, selectedUsers: lightUsers }));
        }
      } catch (error) {
        console.error("Failed to fetch team users", error);
        if (!cancelled) {
          dispatchAlert({ message: "Ekip üyeleri yüklenirken bir hata oluştu", type: "Error" });
        }
      } finally {
        if (!cancelled) {
          dispatchBusy({ isBusy: false });
        }
      }
    };

    void fetchTeamUsers();
    return () => {
      cancelled = true;
    };
  }, [selectedDepartment, selectedLevel, hasPerm, dispatchBusy, dispatchAlert]);

  // Auto-apply initial filter for non-admin users once their team users are loaded
  useEffect(() => {
    if (
      hasInitialAppliedRef.current ||
      !authReady ||
      hasPerm ||
      !formData.week ||
      !formData.year ||
      formData.selectedUsers.length === 0 ||
      !onFilterApply
    ) {
      return;
    }

    const weekNum = parseInt(formData.week, 10);
    const yearNum = parseInt(formData.year, 10);
    if (Number.isNaN(weekNum) || Number.isNaN(yearNum) || weekNum < 1 || weekNum > 53) {
      return;
    }

    hasInitialAppliedRef.current = true;
    const { startDate, endDate } = getDateRangeFromWeek(weekNum, yearNum);
    onFilterApply({ ...formData, startDate, endDate });
  }, [authReady, hasPerm, formData, onFilterApply]);

  const dateRange = useMemo(() => {
    const weekNum = parseInt(formData.week, 10);
    const yearNum = parseInt(formData.year, 10);
    if (Number.isNaN(weekNum) || Number.isNaN(yearNum) || weekNum < 1 || weekNum > 53) {
      return null;
    }
    const { startDate, endDate } = getDateRangeFromWeek(weekNum, yearNum);
    const fmt = (iso: string) => {
      const [y, m, d] = iso.split("-");
      return `${d}.${m}.${y}`;
    };
    return `${fmt(startDate)} - ${fmt(endDate)}`;
  }, [formData.week, formData.year]);

  const selectedDayItems = useMemo(
    () => DAY_OPTIONS.filter((o) => formData.selectedDays.includes(o.id)),
    [formData.selectedDays]
  );

  const selectedPercentageItems = useMemo(
    () => PERCENTAGE_OPTIONS.filter((o) => formData.selectedPercentage.includes(o.id)),
    [formData.selectedPercentage]
  );

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (selectedDepartment && hasPerm) count++;
    if (selectedLevel) count++;
    if (formData.selectedDays.length > 0) count++;
    if (formData.selectedPercentage.length > 0) count++;
    if (formData.selectedUsers.length > 0 && hasPerm) count++;
    if (formData.showAll) count++;
    return count;
  }, [selectedDepartment, selectedLevel, formData, hasPerm]);

  const handleInputChange = <K extends keyof filterData>(field: K, value: filterData[K]) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleDepartmentChange = (value: TicketDepartmensListDto | null) => {
    setSelectedDepartment(value);
    setFormData((prev) => ({
      ...prev,
      selectedDepartmentForm: value?.id ?? "",
      selectedUsers: [],
    }));
  };

  const handleLevelChange = (value: any | null) => {
    setSelectedLevel(value);
    setFormData((prev) => ({
      ...prev,
      selectedLevelForm: value ? value.id : null,
      selectedUsers: [],
    }));
  };

  const handleFilterReset = () => {
    setSelectedLevel(null);
    if (!hasPerm) {
      const data: filterData = {
        selectedLevelForm: null,
        selectedUsers: teamUsers,
        selectedDepartmentForm: selectedDepartment?.id ?? "",
        week: initialWeek ? initialWeek.toString() : "",
        year: initialYear ? initialYear.toString() : new Date().getFullYear().toString(),
        selectedDays: [],
        selectedPercentage: [],
        showAll: false,
      };
      setFormData(data);
      onFilterApply?.(data);
    } else {
      setTeamUsers([]);
      setSelectedDepartment(null);
      const data: filterData = {
        selectedUsers: [],
        selectedDepartmentForm: "",
        selectedLevelForm: null,
        week: initialWeek ? initialWeek.toString() : "",
        year: initialYear ? initialYear.toString() : new Date().getFullYear().toString(),
        selectedDays: [],
        selectedPercentage: [],
        showAll: false,
      };
      setFormData(data);
      onFilterApply?.(data);
    }
  };

  const handleFilterApply = () => {
    if (!formData.week || !formData.year) {
      dispatchAlert({ message: "Hafta ve yıl değerleri gereklidir", type: "Warning" });
      return;
    }

    if (
      (formData.selectedDays.length > 0 && formData.selectedPercentage.length === 0) ||
      (formData.selectedDays.length === 0 && formData.selectedPercentage.length > 0)
    ) {
      dispatchAlert({
        message: "Gün ve yoğunluk değerleri birlikte seçilmeli.",
        type: "Warning",
      });
      return;
    }

    const weekNum = parseInt(formData.week, 10);
    const yearNum = parseInt(formData.year, 10);
    if (Number.isNaN(weekNum) || weekNum < 1 || weekNum > 53) {
      dispatchAlert({ message: "Hafta değeri 1-53 aralığında olmalıdır", type: "Error" });
      return;
    }

    const { startDate, endDate } = getDateRangeFromWeek(weekNum, yearNum);
    const updatedFormData: filterData = {
      ...formData,
      selectedUsers:
        !hasPerm && formData.selectedUsers.length === 0 ? teamUsers : formData.selectedUsers,
      startDate,
      endDate,
    };

    onFilterApply?.(updatedFormData);
    setShowFilter(false);
  };

  const isPersonDisabled = (!selectedDepartment && !selectedLevel) || (!hasPerm && !isManager);

  const getDeptLabel = useCallback((o: TicketDepartmensListDto) => o.departmentText || "", []);
  const getLevelLabel = useCallback((o: any) => o.description || "", []);
  const getDayLabel = useCallback((o: (typeof DAY_OPTIONS)[number]) => o.description, []);
  const getPercentLabel = useCallback(
    (o: (typeof PERCENTAGE_OPTIONS)[number]) => o.description,
    []
  );
  const getUserLabel = useCallback(
    (o: UserApp) => `${o.firstName ?? ""} ${o.lastName ?? ""}`.trim(),
    []
  );

  return (
    <div className="overflow-hidden rounded-xl border border-border/60 bg-card shadow-sm">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-border/50 bg-muted/30 px-4 py-2.5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setShowFilter((v) => !v)}
            aria-expanded={showFilter}
            className="flex items-center gap-2 rounded-lg bg-indigo-50 px-3 py-1.5 text-sm font-semibold text-indigo-700 transition-colors hover:bg-indigo-100 dark:bg-indigo-950/60 dark:text-indigo-300 dark:hover:bg-indigo-950"
          >
            <SlidersHorizontal className="size-4" aria-hidden />
            Filtre Ayarları
            {activeFilterCount > 0 && (
              <span className="rounded-full bg-indigo-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                {activeFilterCount}
              </span>
            )}
          </button>

          {dateRange && (
            <div className="hidden items-center gap-1.5 rounded-lg border border-indigo-200/60 bg-indigo-50/50 px-2.5 py-1 sm:flex dark:border-indigo-900 dark:bg-indigo-950/40">
              <CalendarRange className="size-3.5 text-indigo-500" aria-hidden />
              <span className="text-xs font-medium text-muted-foreground">{dateRange}</span>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => setShowFilter((v) => !v)}
          className="flex size-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 transition-colors hover:bg-indigo-100 dark:bg-indigo-950/60 dark:text-indigo-300"
          aria-label={showFilter ? "Filtreyi Kapat" : "Filtreyi Aç"}
        >
          {showFilter ? (
            <ChevronUp className="size-4" aria-hidden />
          ) : (
            <ChevronDown className="size-4" aria-hidden />
          )}
        </button>
      </div>

      {/* Expandable content */}
      {showFilter && (
        <div className="grid grid-cols-1 gap-6 p-4 lg:grid-cols-12">
          {/* Left: Filters */}
          <div className="space-y-4 lg:col-span-9">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <CalendarSearchableSelect
                options={departmentData}
                value={selectedDepartment}
                onChange={handleDepartmentChange}
                getLabel={getDeptLabel}
                label="Departman"
                placeholder="Departman Seçiniz"
                disabled={!hasPerm}
                icon={<Building2 className="size-3.5" aria-hidden />}
              />

              <CalendarSearchableSelect
                options={levelData}
                value={selectedLevel}
                onChange={handleLevelChange}
                getLabel={getLevelLabel}
                label="Seviye"
                placeholder="Seviye Seçiniz"
                disabled={!hasPerm && !isManager}
                icon={<BarChart2 className="size-3.5" aria-hidden />}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <FieldLabel icon={<CalendarRange className="size-3.5" aria-hidden />}>
                  Hafta
                </FieldLabel>
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <CalendarRange
                      className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
                      aria-hidden
                    />
                    <input
                      type="number"
                      min={1}
                      max={53}
                      placeholder="1-53"
                      value={formData.week || ""}
                      onChange={(e) => handleInputChange("week", e.target.value)}
                      className="h-9 w-full rounded-lg border border-border/70 bg-background pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground transition-all focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100 dark:focus:ring-indigo-950"
                    />
                  </div>
                  {dateRange && (
                    <span className="whitespace-nowrap text-xs text-muted-foreground">
                      ({dateRange})
                    </span>
                  )}
                </div>
              </div>
              <div>
                <FieldLabel icon={<Calendar className="size-3.5" aria-hidden />}>Yıl</FieldLabel>
                <div className="relative">
                  <Calendar
                    className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
                    aria-hidden
                  />
                  <input
                    type="number"
                    min={2020}
                    max={2100}
                    value={formData.year || ""}
                    onChange={(e) => handleInputChange("year", e.target.value)}
                    className="h-9 w-full rounded-lg border border-border/70 bg-background pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground transition-all focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100 dark:focus:ring-indigo-950"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <CalendarMultiSelect
                options={DAY_OPTIONS}
                value={selectedDayItems}
                onChange={(items) =>
                  handleInputChange(
                    "selectedDays",
                    items.map((i) => i.id)
                  )
                }
                getLabel={getDayLabel}
                label="Gün"
                icon={<CalendarRange className="size-3.5" aria-hidden />}
                placeholder="Gün Seçiniz"
              />

              <CalendarMultiSelect
                options={[...PERCENTAGE_OPTIONS]}
                value={selectedPercentageItems}
                onChange={(items) =>
                  handleInputChange(
                    "selectedPercentage",
                    items.map((i) => i.id)
                  )
                }
                getLabel={getPercentLabel}
                label="Yoğunluk"
                icon={<Percent className="size-3.5" aria-hidden />}
                placeholder="Yoğunluk Seçiniz"
                renderOption={(opt) => (
                  <div className="flex items-center gap-2">
                    <span
                      className="size-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: opt.color }}
                    />
                    <span>{opt.description}</span>
                  </div>
                )}
                renderChip={(item, onRemove) => (
                  <span
                    className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs"
                    style={{
                      backgroundColor: `${item.color}18`,
                      borderColor: `${item.color}40`,
                      color: item.color === "#EAB308" ? "#854d0e" : item.color,
                    }}
                  >
                    <span
                      className="size-1.5 shrink-0 rounded-full"
                      style={{ backgroundColor: item.color }}
                    />
                    {item.description}
                    <button
                      type="button"
                      aria-label={`${item.description} kaldır`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemove();
                      }}
                      className="opacity-70 hover:opacity-100"
                    >
                      <X className="size-2.5" aria-hidden />
                    </button>
                  </span>
                )}
              />
            </div>

            <div>
              <CalendarMultiSelect
                options={teamUsers}
                value={formData.selectedUsers}
                onChange={(items) => handleInputChange("selectedUsers", items)}
                getLabel={getUserLabel}
                label="Kişi"
                icon={<User className="size-3.5" aria-hidden />}
                placeholder="Kişi Seçiniz"
                disabled={isPersonDisabled}
                showClearFooter
                renderOption={(opt) => {
                  const cachedPhoto = opt.id ? userPhotoById[opt.id] : undefined;
                  return (
                    <div className="flex items-center gap-2">
                      {cachedPhoto ? (
                        <img
                          src={cachedPhoto}
                          alt={getUserLabel(opt)}
                          className="size-6 shrink-0 rounded-full object-cover"
                        />
                      ) : (
                        <div className="flex size-6 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-[9px] font-bold text-indigo-600">
                          {getUserInitials(opt.firstName, opt.lastName)}
                        </div>
                      )}
                      <span>{getUserLabel(opt)}</span>
                    </div>
                  );
                }}
                renderChip={(item, onRemove) => {
                  const cachedPhoto = item.id ? userPhotoById[item.id] : undefined;
                  return (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200/70 bg-indigo-50 py-0.5 pl-0.5 pr-1.5 text-xs text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300">
                      {cachedPhoto ? (
                        <img
                          src={cachedPhoto}
                          alt={getUserLabel(item)}
                          className="size-4 rounded-full object-cover"
                        />
                      ) : (
                        <div className="flex size-4 items-center justify-center rounded-full bg-indigo-200 text-[8px] font-bold text-indigo-700">
                          {getUserInitials(item.firstName, item.lastName)}
                        </div>
                      )}
                      {getUserLabel(item)}
                      {!isPersonDisabled && (
                        <button
                          type="button"
                          aria-label={`${getUserLabel(item)} kaldır`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onRemove();
                          }}
                          className="text-indigo-400 hover:text-indigo-600"
                        >
                          <X className="size-2.5" aria-hidden />
                        </button>
                      )}
                    </span>
                  );
                }}
              />

              {!selectedDepartment && !selectedLevel && (
                <p className="mt-1.5 flex items-center gap-1 text-xs text-muted-foreground">
                  <Info className="size-3.5 shrink-0" aria-hidden />
                  Önce bir departman veya seviye seçmelisiniz
                </p>
              )}
            </div>

            {hasPerm && (
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  role="switch"
                  aria-checked={formData.showAll}
                  aria-label="Herkesi Getir"
                  onClick={() => handleInputChange("showAll", !formData.showAll)}
                  className={cn(
                    "relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors",
                    formData.showAll ? "bg-indigo-600" : "bg-muted"
                  )}
                >
                  <span
                    className={cn(
                      "pointer-events-none inline-block size-4 rounded-full bg-white shadow-sm transition-transform",
                      formData.showAll ? "translate-x-4" : "translate-x-0"
                    )}
                  />
                </button>
                <span className="select-none text-sm text-muted-foreground">Herkesi Getir</span>
              </div>
            )}
          </div>

          {/* Right: Summary + Actions */}
          <div className="flex flex-col gap-4 lg:col-span-3">
            <div className="hidden space-y-3 rounded-xl border border-border/60 bg-muted/30 p-4 md:block">
              <p className="text-xs font-bold uppercase tracking-wide text-foreground">
                Filtre Özeti
              </p>
              <div className="space-y-2">
                <StatRow
                  icon={<Building2 className="size-3.5" aria-hidden />}
                  label="Departman"
                  value={selectedDepartment ? selectedDepartment.departmentText || "—" : "Seçilmedi"}
                />
                <StatRow
                  icon={<BarChart2 className="size-3.5" aria-hidden />}
                  label="Seviye"
                  value={selectedLevel ? selectedLevel.description : "Seçilmedi"}
                />
                <StatRow
                  icon={<CalendarRange className="size-3.5" aria-hidden />}
                  label="Hafta/Yıl"
                  value={
                    formData.week && formData.year
                      ? `${formData.week}. Hafta, ${formData.year}`
                      : "Seçilmedi"
                  }
                />
                <StatRow
                  icon={<Users className="size-3.5" aria-hidden />}
                  label="Seçili Kişi"
                  value={
                    formData.selectedUsers.length > 0
                      ? `${formData.selectedUsers.length} kişi`
                      : "Seçilmedi"
                  }
                />
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <Button
                type="button"
                onClick={handleFilterApply}
                className="w-full gap-2 bg-indigo-600 text-white shadow-sm hover:bg-indigo-700"
              >
                <SlidersHorizontal className="size-4" aria-hidden />
                Filtreleri Uygula
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={handleFilterReset}
                className="w-full gap-2"
              >
                <RefreshCw className="size-4" aria-hidden />
                Filtreleri Sıfırla
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default FilterCalendar;
