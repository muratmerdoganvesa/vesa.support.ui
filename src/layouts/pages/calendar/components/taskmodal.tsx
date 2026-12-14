import React, { ChangeEvent, useCallback, useEffect, useRef, useState } from "react";
import {
  UserApp,
  UserApi,
  UserCalendarApi,
  UserCalendarInsertDto,
  WorkCompanyDto,
  WorkLocation,
} from "api/generated/api";
import { clientData, getWorkLocationData, IWorkLocation } from "../controller";
import { useAlert } from "layouts/pages/hooks/useAlert";
import getConfiguration from "confiuration";
import { Check, ClipboardPaste, X } from "lucide-react";
import { Button } from "components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "components/ui/dialog";
import { cn } from "lib/utils";
import { collectAndStripUserPhotos, PERCENTAGE_OPTIONS } from "../utils/utils";
import { CalendarSearchableSelect } from "./CalendarSelects";

interface TaskModalProps {
  open: boolean;
  onClose: () => void;
  selectedDate: { start: string; end: string };
  selectedUsers: UserApp | null;
  onAddTask: (task: UserCalendarInsertDto) => Promise<boolean> | Promise<void> | void;
  hasPerm?: boolean;
  personnelOptions?: UserApp[];
  clientOptions?: WorkCompanyDto[];
  workLocationOptions?: IWorkLocation[];
}

interface CopiedData {
  title?: string;
  description?: string;
  user?: string | number | null;
  customer?: string | number | null;
  workLocation?: string | number | null;
  startDate?: string;
  endDate?: string;
  density?: number;
  isAvailable?: boolean;
}

const inputClass =
  "h-9 w-full rounded-lg border border-border/70 bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground transition-all focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100 dark:focus:ring-indigo-950";

const FieldLabel = ({ children }: { children: React.ReactNode }) => (
  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
    {children}
  </label>
);

export default function TaskModal({
  open,
  onClose,
  selectedDate,
  selectedUsers,
  onAddTask,
  hasPerm,
  personnelOptions,
  clientOptions,
  workLocationOptions,
}: TaskModalProps) {
  const [title, setTitle] = useState("");
  const [isAvailable, setIsAvailable] = useState(false);
  const [clientFetchData, setClientFetchData] = useState<WorkCompanyDto[]>([]);
  const [client, setClient] = useState<WorkCompanyDto | null>(null);
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [density, setDensity] = useState<number>(0);
  const [description, setDescription] = useState("");
  const [userAppFetchData, setUserAppFetchData] = useState<UserApp[]>([]);
  const [userApp, setUserApp] = useState<UserApp | null>(null);
  const [workLocationData, setWorkLocationData] = useState<IWorkLocation[]>([]);
  const [workLocation, setWorkLocation] = useState<IWorkLocation | null>(null);
  const [storedData, setStoredData] = useState<CopiedData | null>(null);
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
    if (selectedDate && open) {
      setStart(selectedDate.start);
      setEnd(selectedDate.end);
    }
  }, [selectedDate, open]);

  useEffect(() => {
    if (open && selectedUsers) {
      setUserApp(selectedUsers);
    }
  }, [open, selectedUsers]);

  // Refresh clipboard state every time the modal opens so copies made in the same session show up
  useEffect(() => {
    if (!open) return;
    try {
      const storedItem = localStorage.getItem("CopiedData");
      if (storedItem) {
        setStoredData(JSON.parse(storedItem) as CopiedData);
      } else {
        setStoredData(null);
      }
    } catch {
      setStoredData(null);
    }
  }, [open]);

  const handlePaste = useCallback(() => {
    try {
      const storedItem = localStorage.getItem("CopiedData");
      if (!storedItem) return;
      const parsedData: CopiedData = JSON.parse(storedItem);

      setTitle(parsedData.title ?? "");
      setDensity(Number(parsedData.density) || 0);
      setDescription(parsedData.description ?? "");
      setIsAvailable(Boolean(parsedData.isAvailable));

      const foundUserApp =
        parsedData.user != null
          ? userAppFetchData.find((u) => String(u.id) === String(parsedData.user))
          : null;
      const foundClient =
        parsedData.customer != null
          ? clientFetchData.find((c) => String(c.id) === String(parsedData.customer))
          : null;
      const foundWorkLocation =
        parsedData.workLocation != null
          ? workLocationData.find((l) => String(l.id) === String(parsedData.workLocation))
          : null;

      setUserApp(foundUserApp || null);
      setClient(foundClient ? { ...foundClient } : null);
      setWorkLocation(foundWorkLocation ? { ...foundWorkLocation } : null);
      dispatchAlert({ message: "Kopyalanan görev bilgileri yapıştırıldı", type: "Success" });
    } catch (error) {
      console.error("Paste error:", error);
      dispatchAlert({ message: "Veriler yapıştırılırken bir hata oluştu", type: "Error" });
    }
  }, [userAppFetchData, clientFetchData, workLocationData, dispatchAlert]);

  const handleClose = useCallback(() => {
    onClose();
    setTitle("");
    setStart("");
    setEnd("");
    setDensity(0);
    setDescription("");
    setClient(null);
    setUserApp(null);
    setWorkLocation(null);
    setIsAvailable(false);
    setSubmitting(false);
  }, [onClose]);

  const handleSubmit = async (): Promise<void> => {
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

    const newTask: UserCalendarInsertDto = {
      name: title,
      startDate: start,
      endDate: end,
      percentage: (density ?? 0).toString(),
      customerRefId: client?.id,
      userAppId: userApp.id,
      description,
      isAvailable,
    };
    if (workLocation?.id) {
      newTask.workLocation = workLocation.id as WorkLocation;
    }

    try {
      setSubmitting(true);
      const result = await onAddTask(newTask);
      if (result !== false) {
        handleClose();
      }
    } finally {
      setSubmitting(false);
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
              Yeni Görev Ekle
            </DialogTitle>
            <div className="flex items-center gap-1.5">
              {storedData && (
                <button
                  type="button"
                  onClick={handlePaste}
                  title="Kopyalanan görevi yapıştır"
                  aria-label="Kopyalanan görevi yapıştır"
                  className="flex size-8 items-center justify-center rounded-lg border border-border/70 text-muted-foreground transition-all hover:bg-accent hover:text-foreground"
                >
                  <ClipboardPaste className="size-4" aria-hidden />
                </button>
              )}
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
              {submitting ? "Ekleniyor..." : "Ekle"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
