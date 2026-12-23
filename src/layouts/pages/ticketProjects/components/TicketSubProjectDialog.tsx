import { useEffect, useMemo, useState } from "react";
import { Check, ChevronDown, X } from "lucide-react";

import { ListModuleDto, ProjectSupportTypes, UserAppDto } from "api/generated";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "components/ui/dialog";
import { Button } from "components/ui/button";
import { Input } from "components/ui/input";
import { Label } from "components/ui/label";
import { RadioGroup, RadioGroupItem } from "components/ui/radio-group";
import { Switch } from "components/ui/switch";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "components/ui/popover";
import { cn } from "lib/utils";
import type { TicketSubProjectDto } from "../api/ticketSubProjectsApi";
import {
  resolveSubProjectSupportType,
  subProjectSupportTypeOptions,
} from "../projectSupportTypeHelpers";
import TypedDateInput from "./TypedDateInput";

type TicketSubProjectFormValues = {
  name: string;
  userIds: string[];
  users: UserAppDto[];
  moduleIds: string[];
  effortDuration: number | null;
  projectSubSupportType: ProjectSupportTypes;
  hasVesaconsUsers: boolean;
  beginDate: string;
  endDate: string;
  isActive: boolean;
  isCompleted: boolean;
};

const toDateInputValue = (value?: string | null): string => {
  if (!value) return "";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return value.length >= 10 ? value.slice(0, 10) : "";
  }
  const year = parsed.getFullYear();
  const month = String(parsed.getMonth() + 1).padStart(2, "0");
  const day = String(parsed.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const toNullableDatePayload = (value: string): string | null => {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
};

type TicketSubProjectDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingItem?: TicketSubProjectDto | null;
  modules: ListModuleDto[];
  projectUsers: UserAppDto[];
  defaultSupportType?: ProjectSupportTypes | null;
  onSubmit: (values: TicketSubProjectFormValues) => Promise<void>;
};

const getUserSearchText = (user: UserAppDto) =>
  `${user.firstName ?? ""} ${user.lastName ?? ""} ${user.email ?? ""}`.trim().toLowerCase();

const emptyForm = (supportType?: ProjectSupportTypes | null): TicketSubProjectFormValues => ({
  name: "",
  userIds: [],
  users: [],
  moduleIds: [],
  effortDuration: null,
  projectSubSupportType: resolveSubProjectSupportType(supportType),
  hasVesaconsUsers: false,
  beginDate: "",
  endDate: "",
  isActive: true,
  isCompleted: false,
});

const TicketSubProjectDialog = ({
  open,
  onOpenChange,
  editingItem,
  modules,
  projectUsers = [],
  defaultSupportType,
  onSubmit,
}: TicketSubProjectDialogProps) => {
  const isEdit = Boolean(editingItem);

  const [values, setValues] = useState<TicketSubProjectFormValues>(emptyForm());
  const [employeesOpen, setEmployeesOpen] = useState(false);
  const [employeeSearch, setEmployeeSearch] = useState("");
  const [modulesOpen, setModulesOpen] = useState(false);
  const [moduleSearch, setModuleSearch] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!open) return;

    if (editingItem) {
      const existingUsers = editingItem.users ?? [];
      const userIds =
        editingItem.userIds?.length > 0
          ? editingItem.userIds
          : existingUsers.map((user) => user.id).filter(Boolean) as string[];
      const users = userIds
        .map((userId) =>
          projectUsers.find((user) => user.id === userId)
          ?? existingUsers.find((user) => user.id === userId)
        )
        .filter((user): user is UserAppDto => Boolean(user));
      const moduleIds =
        editingItem.moduleIds?.length > 0
          ? editingItem.moduleIds
          : (editingItem.modules ?? []).map((mod) => mod.id).filter(Boolean) as string[];

      setValues({
        name: editingItem.name ?? "",
        userIds,
        users,
        moduleIds,
        effortDuration: editingItem.effortDuration,
        projectSubSupportType: resolveSubProjectSupportType(editingItem.projectSubSupportType),
        hasVesaconsUsers: Boolean(editingItem.hasVesaconsUsers),
        beginDate: toDateInputValue(editingItem.beginDate),
        endDate: toDateInputValue(editingItem.endDate),
        isActive: editingItem.isActive !== false,
        isCompleted: Boolean(editingItem.isCompleted),
      });
    } else {
      setValues(emptyForm(defaultSupportType));
    }

    setEmployeesOpen(false);
    setModulesOpen(false);
    setEmployeeSearch("");
    setModuleSearch("");
  }, [open, editingItem, defaultSupportType]);

  const employeeOptions = useMemo(() => {
    const byId = new Map<string, UserAppDto>();

    for (const user of projectUsers) {
      if (user.id) byId.set(user.id, user);
    }

    for (const user of values.users) {
      if (user.id && !byId.has(user.id)) byId.set(user.id, user);
    }

    const list = Array.from(byId.values());
    const query = employeeSearch.trim().toLowerCase();
    if (!query) return list;

    return list.filter((user) => getUserSearchText(user).includes(query));
  }, [projectUsers, values.users, employeeSearch]);

  const selectedEmployees = useMemo(
    () =>
      values.userIds
        .map(
          (userId) =>
            projectUsers.find((user) => user.id === userId)
            ?? values.users.find((user) => user.id === userId)
        )
        .filter((user): user is UserAppDto => Boolean(user)),
    [projectUsers, values.userIds, values.users]
  );

  const selectedModules = useMemo(
    () => modules.filter((mod) => mod.id && values.moduleIds.includes(mod.id)),
    [modules, values.moduleIds]
  );

  const moduleOptions = useMemo(() => {
    const query = moduleSearch.trim().toLowerCase();
    const list = modules.filter((mod) => Boolean(mod.id));
    if (!query) return list;

    return list.filter((mod) => (mod.name ?? "").toLowerCase().includes(query));
  }, [modules, moduleSearch]);

  const handleRemoveEmployee = (userId: string) => {
    setValues((prev) => ({
      ...prev,
      users: prev.users.filter((user) => user.id !== userId),
      userIds: prev.userIds.filter((id) => id !== userId),
    }));
  };

  const handleToggleEmployee = (user: UserAppDto) => {
    if (!user.id) return;
    const isSelected = values.userIds.includes(user.id);
    if (isSelected) {
      handleRemoveEmployee(user.id);
      return;
    }

    setValues((prev) => ({
      ...prev,
      users: [...prev.users, user],
      userIds: [...prev.userIds, user.id as string],
    }));
  };

  const handleToggleModule = (moduleId: string) => {
    setValues((prev) => {
      const isSelected = prev.moduleIds.includes(moduleId);
      return {
        ...prev,
        moduleIds: isSelected
          ? prev.moduleIds.filter((id) => id !== moduleId)
          : [...prev.moduleIds, moduleId],
      };
    });
  };

  const handleSave = async () => {
    if (!values.name.trim()) return;

    const beginDate = toNullableDatePayload(values.beginDate);
    const endDate = toNullableDatePayload(values.endDate);
    if (beginDate && endDate && endDate < beginDate) {
      return;
    }

    setIsSaving(true);
    try {
      await onSubmit({
        ...values,
        name: values.name.trim(),
        beginDate: beginDate ?? "",
        endDate: endDate ?? "",
      });
      onOpenChange(false);
    } finally {
      setIsSaving(false);
    }
  };

  const hasInvalidDateRange =
    Boolean(values.beginDate) &&
    Boolean(values.endDate) &&
    values.endDate < values.beginDate;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Alt Projeyi Düzenle" : "Alt Proje Ekle"}</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="sub-project-name">Ad</Label>
            <Input
              id="sub-project-name"
              type="text"
              placeholder="Alt proje adı giriniz"
              value={values.name}
              onChange={(e) => setValues((prev) => ({ ...prev, name: e.target.value }))}
              aria-label="Alt proje adı"
            />
          </div>

          <div className="space-y-1.5">
            <Label id="sub-project-support-type-label">Proje tipi</Label>
            <RadioGroup
              value={String(values.projectSubSupportType)}
              onValueChange={(value) =>
                setValues((prev) => ({
                  ...prev,
                  projectSubSupportType: Number(value) as ProjectSupportTypes,
                }))
              }
              className="flex flex-wrap gap-2"
              aria-labelledby="sub-project-support-type-label"
            >
              {subProjectSupportTypeOptions.map((option) => {
                const isSelected = values.projectSubSupportType === option.value;
                return (
                  <label
                    key={option.value}
                    htmlFor={`sub-project-support-type-${option.value}`}
                    className={cn(
                      "inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium transition-colors",
                      isSelected
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-input bg-transparent text-foreground hover:bg-muted/50",
                    )}
                  >
                    <RadioGroupItem
                      value={String(option.value)}
                      id={`sub-project-support-type-${option.value}`}
                      aria-label={option.label}
                    />
                    {option.label}
                  </label>
                );
              })}
            </RadioGroup>
          </div>

          <div className="space-y-1.5">
            <Label>Çalışanlar</Label>
            <Popover
              modal
              open={employeesOpen}
              onOpenChange={(nextOpen) => {
                setEmployeesOpen(nextOpen);
                if (!nextOpen) setEmployeeSearch("");
              }}
            >
              <PopoverTrigger asChild>
                <div
                  role="button"
                  tabIndex={0}
                  aria-expanded={employeesOpen}
                  aria-label="Çalışan seç"
                  className="flex min-h-8 w-full cursor-pointer flex-wrap items-center gap-1 rounded-lg border border-input bg-transparent px-2.5 py-1.5 text-sm transition-colors hover:bg-muted/50 focus-visible:border-ring focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") setEmployeesOpen(true);
                  }}
                >
                  {selectedEmployees.length === 0 ? (
                    <span className="text-muted-foreground">Çalışan seçiniz</span>
                  ) : (
                    selectedEmployees.map((user) => (
                      <span
                        key={user.id}
                        className="flex items-center gap-1 rounded-md bg-muted px-1.5 py-0.5 text-xs font-medium"
                      >
                        {user.firstName} {user.lastName}
                        <button
                          type="button"
                          aria-label={`${user.firstName} ${user.lastName} kaldır`}
                          className="rounded hover:text-destructive"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (user.id) handleRemoveEmployee(user.id);
                          }}
                        >
                          <X className="size-3" />
                        </button>
                      </span>
                    ))
                  )}
                  <ChevronDown className="ml-auto size-4 shrink-0 text-muted-foreground" />
                </div>
              </PopoverTrigger>
              <PopoverContent
                className="z-[10060] w-80 p-0"
                align="start"
                side="bottom"
                avoidCollisions={false}
                onWheel={(e) => e.stopPropagation()}
              >
                <Command shouldFilter={false} className="h-auto overflow-hidden">
                  <CommandInput
                    placeholder="Çalışan ara"
                    value={employeeSearch}
                    onValueChange={setEmployeeSearch}
                  />
                  <CommandList className="max-h-72 overflow-y-auto overscroll-contain [scrollbar-width:thin]">
                    <CommandEmpty>
                      {projectUsers.length === 0
                        ? "Bu projede çalışan bulunamadı"
                        : "Çalışan bulunamadı"}
                    </CommandEmpty>
                    <CommandGroup>
                      {employeeOptions.map((user) => {
                        if (!user.id) return null;
                        const isSelected = values.userIds.includes(user.id);
                        return (
                          <CommandItem
                            key={user.id}
                            value={`${user.firstName} ${user.lastName} ${user.id}`}
                            data-checked={isSelected}
                            onSelect={() => handleToggleEmployee(user)}
                          >
                            <Check
                              className={cn("size-4", isSelected ? "opacity-100" : "opacity-0")}
                            />
                            <img
                              className="size-8 shrink-0 rounded-full object-cover"
                              src={`data:image/png;base64,${user.photo}`}
                              alt={`${user.firstName ?? ""} ${user.lastName ?? ""}`.trim() || "Çalışan"}
                            />
                            <div className="flex min-w-0 flex-col">
                              <span className="truncate text-sm font-medium">
                                {user.firstName} {user.lastName}
                              </span>
                              <span className="truncate text-xs text-muted-foreground">{user.email}</span>
                            </div>
                          </CommandItem>
                        );
                      })}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
          </div>

          <div className="space-y-1.5">
            <Label>Modüller</Label>
            <Popover
              modal
              open={modulesOpen}
              onOpenChange={(nextOpen) => {
                setModulesOpen(nextOpen);
                if (!nextOpen) setModuleSearch("");
              }}
            >
              <PopoverTrigger asChild>
                <div
                  role="button"
                  tabIndex={0}
                  aria-expanded={modulesOpen}
                  aria-label="Modül seç"
                  className="flex min-h-8 w-full cursor-pointer flex-wrap items-center gap-1 rounded-lg border border-input bg-transparent px-2.5 py-1.5 text-sm transition-colors hover:bg-muted/50 focus-visible:border-ring focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") setModulesOpen(true);
                  }}
                >
                  {selectedModules.length === 0 ? (
                    <span className="text-muted-foreground">Modül seçiniz</span>
                  ) : (
                    selectedModules.map((mod) => (
                      <span
                        key={mod.id}
                        className="flex items-center gap-1 rounded-md bg-muted px-1.5 py-0.5 text-xs font-medium"
                      >
                        {mod.name}
                        <button
                          type="button"
                          aria-label={`${mod.name} kaldır`}
                          className="rounded hover:text-destructive"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (mod.id) handleToggleModule(mod.id);
                          }}
                        >
                          <X className="size-3" />
                        </button>
                      </span>
                    ))
                  )}
                  <ChevronDown className="ml-auto size-4 shrink-0 text-muted-foreground" />
                </div>
              </PopoverTrigger>
              <PopoverContent
                className="z-[10060] w-80 p-0"
                align="start"
                side="bottom"
                avoidCollisions={false}
                onWheel={(e) => e.stopPropagation()}
              >
                <Command shouldFilter={false} className="h-auto overflow-hidden">
                  <CommandInput
                    placeholder="Modül ara"
                    value={moduleSearch}
                    onValueChange={setModuleSearch}
                  />
                  <CommandList className="max-h-72 overflow-y-auto overscroll-contain [scrollbar-width:thin]">
                    <CommandEmpty>Modül bulunamadı</CommandEmpty>
                    <CommandGroup>
                      {moduleOptions.map((mod) => {
                        if (!mod.id) return null;
                        const isSelected = values.moduleIds.includes(mod.id);
                        return (
                          <CommandItem
                            key={mod.id}
                            value={`${mod.name} ${mod.id}`}
                            data-checked={isSelected}
                            onSelect={() => handleToggleModule(mod.id as string)}
                          >
                            <Check
                              className={cn("size-4", isSelected ? "opacity-100" : "opacity-0")}
                            />
                            <span>{mod.name}</span>
                          </CommandItem>
                        );
                      })}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
          </div>

          <div className="space-y-1.5">
            <Label id="sub-project-vesacons-label">
              Kullanıcı adında vesacons geçen giriş yapmış kullanıcı bu alt projeyi görsün
            </Label>
            <p className="text-xs text-muted-foreground">
              Evet ise bu alt proje, bağlı proje ve müşteri aktivite girişinde listelenir. Hayır ise yalnızca alt projeye eklenen çalışanlar görür.
            </p>
            <RadioGroup
              value={values.hasVesaconsUsers ? "true" : "false"}
              onValueChange={(value) =>
                setValues((prev) => ({
                  ...prev,
                  hasVesaconsUsers: value === "true",
                }))
              }
              className="flex flex-wrap gap-2"
              aria-labelledby="sub-project-vesacons-label"
            >
              {[
                { value: "true", label: "Evet" },
                { value: "false", label: "Hayır" },
              ].map((option) => {
                const isSelected = (values.hasVesaconsUsers ? "true" : "false") === option.value;
                return (
                  <label
                    key={option.value}
                    htmlFor={`sub-project-vesacons-${option.value}`}
                    className={cn(
                      "inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium transition-colors",
                      isSelected
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-input bg-transparent text-foreground hover:bg-muted/50",
                    )}
                  >
                    <RadioGroupItem
                      value={option.value}
                      id={`sub-project-vesacons-${option.value}`}
                      aria-label={option.label}
                    />
                    {option.label}
                  </label>
                );
              })}
            </RadioGroup>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="sub-project-effort">Efor süresi (gün)</Label>
            <Input
              id="sub-project-effort"
              type="number"
              min={0}
              step="0.01"
              placeholder="Gün giriniz"
              value={values.effortDuration ?? ""}
              onChange={(e) => {
                const raw = e.target.value;
                setValues((prev) => ({
                  ...prev,
                  effortDuration: raw === "" ? null : Number(raw),
                }));
              }}
              aria-label="Efor süresi (gün)"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="sub-project-begin-date">Başlangıç tarihi</Label>
              <TypedDateInput
                id="sub-project-begin-date"
                value={values.beginDate || null}
                onChange={(iso) =>
                  setValues((prev) => ({ ...prev, beginDate: iso ?? "" }))
                }
                aria-label="Başlangıç tarihi"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sub-project-end-date">Bitiş tarihi</Label>
              <TypedDateInput
                id="sub-project-end-date"
                value={values.endDate || null}
                min={values.beginDate || null}
                onChange={(iso) =>
                  setValues((prev) => ({ ...prev, endDate: iso ?? "" }))
                }
                aria-label="Bitiş tarihi"
              />
            </div>
          </div>
          {hasInvalidDateRange && (
            <p className="text-xs text-destructive" role="alert">
              Bitiş tarihi başlangıç tarihinden önce olamaz.
            </p>
          )}

          <div className="flex items-center justify-between rounded-lg border border-input px-3 py-2">
            <div className="space-y-0.5">
              <Label htmlFor="sub-project-is-active" className="cursor-pointer font-normal">
                Aktif
              </Label>
              <p className="text-xs text-muted-foreground">
                Pasife alınırsa efor girişi durdurulabilir.
              </p>
            </div>
            <Switch
              id="sub-project-is-active"
              checked={values.isActive}
              onCheckedChange={(checked) =>
                setValues((prev) => ({ ...prev, isActive: checked === true }))
              }
              aria-label="Alt proje aktif"
            />
          </div>

          <div className="flex items-center justify-between rounded-lg border border-input px-3 py-2">
            <div className="space-y-0.5">
              <Label htmlFor="sub-project-is-completed" className="cursor-pointer font-normal">
                Tamamlandı
              </Label>
              <p className="text-xs text-muted-foreground">
                Tamamlandığında efor girişi kapatılır.
              </p>
            </div>
            <Switch
              id="sub-project-is-completed"
              checked={values.isCompleted}
              onCheckedChange={(checked) =>
                setValues((prev) => ({ ...prev, isCompleted: checked === true }))
              }
              aria-label="Alt proje tamamlandı"
            />
          </div>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            İptal
          </Button>
          <Button
            type="button"
            disabled={!values.name.trim() || hasInvalidDateRange || isSaving}
            onClick={handleSave}
          >
            {isEdit ? "Güncelle" : "Kaydet"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default TicketSubProjectDialog;
export type { TicketSubProjectFormValues };
