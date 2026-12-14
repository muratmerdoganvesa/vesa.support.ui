import React, { ChangeEvent, useCallback, useEffect, useRef, useState } from "react";
import { clientData, getWorkLocationData, IWorkLocation } from "../controller";
import {
  UserApi,
  UserApp,
  UserCalendarApi,
  UserCalendarListDto,
  WorkCompanyDto,
  WorkLocation,
} from "api/generated/api";
import {
  collectAndStripUserPhotos,
  formatDate,
  mapPercentageToDensity,
  PERCENTAGE_OPTIONS,
} from "../utils/utils";
import getConfiguration from "confiuration";
import { useAlert } from "layouts/pages/hooks/useAlert";
import { Check, Copy, X } from "lucide-react";
import { Button } from "components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "components/ui/dialog";
import { cn } from "lib/utils";
import { CalendarSearchableSelect } from "./CalendarSelects";

interface EventModalProps {
  open: boolean;
  onClose: () => void;
  selectedDate: { start: string; end: string };
  selectedEvent: UserCalendarListDto | null;
  onEditEvent: (event: UserCalendarListDto) => Promise<boolean> | Promise<void> | void;
  hasPerm?: boolean;
  personnelOptions?: UserApp[];
  clientOptions?: WorkCompanyDto[];
  workLocationOptions?: IWorkLocation[];
}

const inputClass =
  "h-9 w-full rounded-lg border border-border/70 bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground transition-all focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100 dark:focus:ring-indigo-950";

const FieldLabel = ({ children }: { children: React.ReactNode }) => (
  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
    {children}
  </label>
);

export default function EventModal({
  open,
  onClose,
  selectedEvent,
  onEditEvent,
  hasPerm,
  personnelOptions,
  clientOptions,
  workLocationOptions,
}: EventModalProps) {
  const [title, setTitle] = useState("");
  const [isAvailable, setIsAvailable] = useState(false);
  const [clientFetchData, setClientFetchData] = useState<WorkCompanyDto[]>([]);
  const [client, setClient] = useState<WorkCompanyDto | null>(null);
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [description, setDescription] = useState("");
  const [className, setClassName] = useState("");
  const [eventId, setEventId] = useState<string | number | undefined>("");
  const [userApp, setUserApp] = useState<UserApp | null>(null);
  const [userAppFetchData, setUserAppFetchData] = useState<UserApp[]>([]);
  const [density, setDensity] = useState<number>(0);
  const [workLocationData, setWorkLocationData] = useState<IWorkLocation[]>([]);
  const [workLocation, setWorkLocation] = useState<IWorkLocation | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const dispatchAlert = useAlert();

  const fallbackLoadedRef = useRef(false);

  // Sync parent-provided lookup lists whenever they update
  useEffect(() => {
    if (personnelOptions && personnelOptions.length > 0) {
      const { users } = collectAndStripUserPhotos(personnelOptions);
      setUserAppFetchData(users);
    }
  }, [personnelOptions]);

  useEffect(() => {
    if (clientOptions && clientOptions.length > 0) {
      setClientFetchData(clientOptions);
    }
  }, [clientOptions]);

  useEffect(() => {
    if (workLocationOptions && workLocationOptions.length > 0) {
      setWorkLocationData(workLocationOptions);
    }
  }, [workLocationOptions]);

  // Fallback fetch only for lookups not supplied by parent
  useEffect(() => {
    if (!open || fallbackLoadedRef.current) return;
    fallbackLoadedRef.current = true;

    let cancelled = false;

    const loadMissingLookups = async () => {
      const jobs: Promise<void>[] = [];

      if (!clientOptions || clientOptions.length === 0) {
        jobs.push(
          clientData()
            .then((data) => {
              if (!cancelled && data) setClientFetchData(data);
            })
            .catch((err) => console.error("Failed to load clients", err))
        );
      }

      if (!workLocationOptions || workLocationOptions.length === 0) {
        jobs.push(
          getWorkLocationData()
            .then((data) => {
              if (!cancelled && data) setWorkLocationData(data);
            })
            .catch((err) => console.error("Failed to load work locations", err))
        );
      }

      if (!personnelOptions || personnelOptions.length === 0) {
        jobs.push(
          (async () => {
            try {
              const conf = getConfiguration();
              let resolvedHasPerm = hasPerm;
              if (resolvedHasPerm === undefined) {
                const calApi = new UserCalendarApi(conf);
                const permRes = await calApi.apiUserCalendarCheckOtherDeptpermGet();
                resolvedHasPerm = permRes.data.perm;
              }
              if (resolvedHasPerm) {
                const userApi = new UserApi(conf);
                const res = await userApi.apiUserVesaUsersWithoutPhotoGet();
                if (!cancelled) setUserAppFetchData((res.data ?? []) as UserApp[]);
              } else {
                const calApi = new UserCalendarApi(conf);
                const res = await calApi.apiUserCalendarGetUsersByDepartmentAndLevelGet();
                const { users } = collectAndStripUserPhotos(res.data ?? []);
                if (!cancelled) setUserAppFetchData(users);
              }
            } catch (err) {
              console.error("Failed to load personnel", err);
            }
          })()
        );
      }

      await Promise.all(jobs);
    };

    void loadMissingLookups();

    return () => {
      cancelled = true;
    };
  }, [open, hasPerm, personnelOptions, clientOptions, workLocationOptions]);

  useEffect(() => {
    if (!open || !selectedEvent) return;
    setTitle(selectedEvent.name || "");
    setStart(formatDate(selectedEvent.startDate ?? "") || "");
    setEnd(formatDate(selectedEvent.endDate ?? "") || "");
    setClassName(selectedEvent.color || "info");
    setClient(selectedEvent.customerRef ?? null);
    setEventId(selectedEvent.id);
    setDescription(selectedEvent.description || "");
    setUserApp((selectedEvent.userAppDto ?? selectedEvent.userAppDtoWithoutPhoto ?? null) as UserApp | null);
    setDensity(mapPercentageToDensity(selectedEvent.percentage));
    const foundLocation = workLocationData.find((wl) => wl.id === selectedEvent.workLocation) ?? null;
    setWorkLocation(foundLocation);
    setIsAvailable(Boolean(selectedEvent.isAvailable));
  }, [selectedEvent, open, workLocationData]);

  const handleClose = useCallback(() => {
    setSubmitting(false);
    onClose();
  }, [onClose]);

  const handleSubmit = async () => {
    if (!isAvailable && !client) {
      dispatchAlert({ message: "Müşteri seçiniz", type: "Error" });
      return;
    }
    if (!userApp) {
      dispatchAlert({ message: "Personel seçiniz", type: "Error" });
      return;
    }
    if (!start) {
      dispatchAlert({ message: "Başlangıç tarihi giriniz", type: "Error" });
      return;
    }
    if (!end) {
      dispatchAlert({ message: "Bitiş tarihi giriniz", type: "Error" });
      return;
    }
    if (start > end) {
      dispatchAlert({
        message: "Başlangıç tarihi bitiş tarihinden büyük olamaz",
        type: "Error",
      });
      return;
    }

    const updatedEvent: UserCalendarListDto = {
      id: String(eventId ?? ""),
      name: title,
      startDate: start,
      endDate: end,
      color: className || "info",
      customerRefId: client?.id,
      description,
      userAppId: userApp?.id,
      customerRef: client ?? undefined,
      userAppDto: userApp ?? undefined,
      percentage: (density ?? 0).toString(),
      isAvailable,
    };
    if (workLocation?.id) {
      updatedEvent.workLocation = workLocation.id as WorkLocation;
    }

    try {
      setSubmitting(true);
      const result = await onEditEvent(updatedEvent);
      if (result !== false) {
        handleClose();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopy = () => {
    if (!selectedEvent) return;
    const data = {
      title: title || selectedEvent.name || "",
      description: description || selectedEvent.description || "",
      user: userApp?.id ?? selectedEvent.userAppId ?? null,
      customer: client?.id ?? selectedEvent.customerRef?.id ?? selectedEvent.customerRefId ?? null,
      workLocation: workLocation?.id ?? selectedEvent.workLocation ?? null,
      startDate: start,
      endDate: end,
      density,
      isAvailable,
    };
    try {
      localStorage.setItem("CopiedData", JSON.stringify(data));
      dispatchAlert({ message: "Görev bilgileri kopyalandı", type: "Success" });
    } catch (error) {
      console.error("localStorage'a veri kaydederken hata oluştu:", error);
      dispatchAlert({ message: "Kopyalama sırasında bir hata oluştu", type: "Error" });
    }
  };

  const selectedPercentage = PERCENTAGE_OPTIONS.find((o) => o.id === density) || null;
  const getUserLabel = useCallback(
    (o: UserApp) => `${o.firstName ?? ""} ${o.lastName ?? ""}`.trim(),
    []
  );
  const getClientLabel = useCallback((o: WorkCompanyDto) => o.name ?? "", []);
  const getLocationLabel = useCallback((o: IWorkLocation) => o.description ?? "", []);
  const getPercentLabel = useCallback(
    (o: (typeof PERCENTAGE_OPTIONS)[number]) => o.description,
    []
  );

  return (
    <Dialog
      open={open}
      onOpenChange={(isOpen) => {
        if (!isOpen) handleClose();
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="max-h-[90vh] w-[95vw] max-w-[500px] gap-0 overflow-y-auto p-0"
      >
        <DialogHeader className="border-b border-border/60 px-6 pt-5 pb-4">
          <div className="flex items-center justify-between">
            <DialogTitle className="text-base font-semibold text-foreground">
              Görevi Düzenle
            </DialogTitle>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleCopy}
                title="Görevi kopyala"
                aria-label="Görevi kopyala"
                className="flex size-8 items-center justify-center rounded-lg border border-border/70 text-muted-foreground transition-all hover:bg-accent hover:text-foreground"
              >
                <Copy className="size-4" aria-hidden />
              </button>
              <button
                type="button"
                onClick={handleClose}
                aria-label="Kapat"
                className="flex size-8 items-center justify-center rounded-lg border border-border/70 text-muted-foreground transition-all hover:bg-accent hover:text-foreground"
              >
                <X className="size-4" aria-hidden />
              </button>
            </div>
          </div>
        </DialogHeader>

        <form
          role="form"
          onSubmit={(e) => {
            e.preventDefault();
            void handleSubmit();
          }}
          className="space-y-4 px-6 py-4"
        >
          <div className="flex items-center justify-end gap-3">
            <span className="select-none text-sm text-muted-foreground">Bugün müsaitim!</span>
            <button
              type="button"
              role="switch"
              aria-checked={isAvailable}
              aria-label="Bugün müsaitim"
              onClick={() => setIsAvailable((v) => !v)}
              className={cn(
                "relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors",
                isAvailable ? "bg-indigo-600" : "bg-muted"
              )}
            >
              <span
                className={cn(
                  "pointer-events-none inline-block size-4 rounded-full bg-white shadow-sm transition-transform",
                  isAvailable ? "translate-x-4" : "translate-x-0"
                )}
              />
            </button>
          </div>

          <div>
            <FieldLabel>Görev Başlığı</FieldLabel>
            <input
              type="text"
              placeholder="Görev Başlığı Giriniz"
              value={title}
              onChange={(e: ChangeEvent<HTMLInputElement>) => setTitle(e.target.value)}
              className={inputClass}
            />
          </div>

          <CalendarSearchableSelect
            options={userAppFetchData}
            value={userApp}
            onChange={(v) => setUserApp(v)}
            getLabel={getUserLabel}
            label="Personel"
            placeholder="Personel Seçiniz"
          />

          <CalendarSearchableSelect
            options={clientFetchData}
            value={client}
            onChange={(v) => setClient(v)}
            getLabel={getClientLabel}
            label="Müşteri"
            placeholder="Müşteri Seçiniz"
          />

          <CalendarSearchableSelect
            options={workLocationData}
            value={workLocation}
            onChange={(v) => setWorkLocation(v)}
            getLabel={getLocationLabel}
            label="Çalışma Yerleri"
            placeholder="Çalışma Yerleri Seçiniz"
          />

          <div className="grid grid-cols-2 gap-3">
            <div>
              <FieldLabel>Başlangıç Tarihi</FieldLabel>
              <input
                type="date"
                value={start}
                onChange={(e: ChangeEvent<HTMLInputElement>) => setStart(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <FieldLabel>Bitiş Tarihi</FieldLabel>
              <input
                type="date"
                value={end}
                onChange={(e: ChangeEvent<HTMLInputElement>) => setEnd(e.target.value)}
                className={inputClass}
              />
            </div>
          </div>

          <div>
            <FieldLabel>Açıklama</FieldLabel>
            <textarea
              placeholder="Açıklama Giriniz"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full resize-none rounded-lg border border-border/70 bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground transition-all focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100 dark:focus:ring-indigo-950"
            />
          </div>

          <CalendarSearchableSelect
            options={[...PERCENTAGE_OPTIONS]}
            value={selectedPercentage}
            onChange={(v) => setDensity(v ? v.id : 0)}
            getLabel={getPercentLabel}
            label="Yoğunluk"
            placeholder="Yoğunluk Seçiniz"
            dropdownDirection="up"
            renderOption={(opt, selected) => (
              <div className="flex w-full items-center gap-2">
                <span
                  className="size-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: opt.color }}
                />
                <span className={cn("flex-1", selected && "font-semibold")}>
                  {opt.description}
                </span>
                {selected && <Check className="size-3 shrink-0 text-indigo-600" aria-hidden />}
              </div>
            )}
          />

          <div className="flex justify-end gap-2 border-t border-border/60 pt-3">
            <Button
              type="button"
              variant="outline"
              onClick={handleClose}
              disabled={submitting}
            >
              İptal
            </Button>
            <Button
              type="submit"
              disabled={submitting}
              className="bg-indigo-600 text-white shadow-sm hover:bg-indigo-700"
            >
              {submitting ? "Güncelleniyor..." : "Güncelle"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
