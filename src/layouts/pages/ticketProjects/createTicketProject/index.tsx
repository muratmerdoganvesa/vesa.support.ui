import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowRight, ChevronDown, FileSpreadsheet, FileUp, X } from "lucide-react";

import {
  UserApi,
  UserAppDto,
  WorkCompanyApi,
  WorkCompanyDto,
  TicketProjectsApi,
  TicketProjectsListDto,
  ListModuleDto,
  ModuleApi,
  ProjectTypes,
  ProjectSupportTypes,
} from "api/generated";
import getConfiguration from "confiuration";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import { useBusy } from "layouts/pages/hooks/useBusy";
import { useAlert } from "layouts/pages/hooks/useAlert";
import { projectTypeOptions } from "layouts/pages/ticketProjects/projectTypeHelpers";
import {
  ProjectSupportType,
  resolveSubProjectSupportType,
  projectSupportTypeOptions,
} from "layouts/pages/ticketProjects/projectSupportTypeHelpers";
import TicketSubProjectsSection from "layouts/pages/ticketProjects/components/TicketSubProjectsSection";
import ActivityFieldRulesSection from "layouts/pages/ticketProjects/components/ActivityFieldRulesSection";
import {
  createTicketSubProject,
  type TicketSubProjectDraftPayload,
} from "layouts/pages/ticketProjects/api/ticketSubProjectsApi";
import { type EffortSummary } from "layouts/pages/ticketProjects/utils/effortDays";
import { downloadProjectImportTemplate } from "layouts/pages/ticketProjects/excel/downloadProjectImportTemplate";
import {
  isProjectImportTemplateFile,
  readProjectImportError,
  uploadProjectImportTemplate,
} from "layouts/pages/ticketProjects/excel/uploadProjectImportTemplate";
import { axiosInstance } from "utils/axiosInstance";

import { Button } from "components/ui/button";
import { Input } from "components/ui/input";
import { Label } from "components/ui/label";
import { Checkbox } from "components/ui/checkbox";
import { Switch } from "components/ui/switch";
import { RadioGroup, RadioGroupItem } from "components/ui/radio-group";
import { cn } from "lib/utils";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "components/ui/select";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "components/ui/popover";

// ─── Shared trigger style ─────────────────────────────────────────────────────

const searchTriggerCls =
  "flex h-8 w-full items-center justify-between gap-1 rounded-lg border border-input bg-transparent px-2.5 py-1 text-sm transition-colors hover:bg-muted/50 focus-visible:border-ring focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50";

const extractCreatedTicketProjectId = (response: unknown): string | null => {
  const payload = (response as { data?: unknown })?.data;
  if (typeof payload === "string" && payload.length > 0) return payload;
  if (payload && typeof payload === "object") {
    const nested =
      (payload as { data?: unknown }).data ?? (payload as { Data?: unknown }).Data;
    if (typeof nested === "string" && nested.length > 0) return nested;
  }
  return null;
};

const foldTurkish = (value: string) =>
  value
    .toLocaleLowerCase("tr-TR")
    .replace(/ş/g, "s")
    .replace(/ğ/g, "g")
    .replace(/ı/g, "i")
    .replace(/ç/g, "c")
    .replace(/ö/g, "o")
    .replace(/ü/g, "u");

const getUserSearchText = (user: UserAppDto) =>
  foldTurkish(
    `${user.firstName ?? ""} ${user.lastName ?? ""} ${user.email ?? ""} ${user.userName ?? ""}`.trim(),
  );

const getUserCommandValue = (user: UserAppDto) =>
  `${user.firstName ?? ""} ${user.lastName ?? ""} ${user.email ?? ""} ${user.id ?? ""}`;

const matchesUserSearch = (user: UserAppDto, query: string) => {
  const normalizedQuery = foldTurkish(query.trim());
  if (!normalizedQuery) return true;
  return getUserSearchText(user).includes(normalizedQuery);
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

const toNullableDatePayload = (value?: string | null): string | null => {
  const trimmed = (value ?? "").trim();
  return trimmed.length > 0 ? trimmed : null;
};

// ─── Component ────────────────────────────────────────────────────────────────

function CreateTicketProject() {
  const [companies, setCompanies] = useState<WorkCompanyDto[]>([]);
  const [projects, setProjects] = useState<TicketProjectsListDto[]>([]);
  const [modules, setModules] = useState<ListModuleDto[]>([]);
  const [selectedUsers, setSelectedUsers] = useState<UserAppDto[]>([]);
  const [selectionUserIds, setSelectionUserIds] = useState<string[]>([]);
  const [selectedKullanici, setSelectedKullanici] = useState<UserAppDto | undefined>();
  const [selectionKullaniciId, setSelectionKullaniciId] = useState<string | undefined>();
  const [searchByName, setSearchByName] = useState<UserAppDto[]>([]);
  const [copyFromAnotherProject, setCopyFromAnotherProject] = useState(false);
  const [pendingSubProjects, setPendingSubProjects] = useState<TicketSubProjectDraftPayload[]>([]);
  const [isBillingTimeLocked, setIsBillingTimeLocked] = useState(false);
  const searchRequestIdRef = useRef(0);
  const searchTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const effortSummaryRef = useRef<EffortSummary>({ totalDays: 0, hasAnyEffort: false });
  const excelInputRef = useRef<HTMLInputElement>(null);
  const [isSystemAdmin, setIsSystemAdmin] = useState(false);

  // Popover open states
  const [managerOpen, setManagerOpen] = useState(false);
  const [managerSearch, setManagerSearch] = useState("");
  const [employeesOpen, setEmployeesOpen] = useState(false);
  const [employeeSearch, setEmployeeSearch] = useState("");

  const [projectData, setProjectData] = useState<TicketProjectsListDto>({
    name: "",
    description: null,
    isActive: true,
    workCompany: null,
    workCompanyId: null,
    subcontractorCompanyId: null,
    manager: null,
    managerId: null,
    userIds: null,
    projectCategory: null,
    projectCategoryId: null,
    risks: null,
    reportsUrl: null,
    subProjectName: null,
    copiedProjectId: null,
    isUserCopied: null,
    module: null,
    moduleId: null,
    costStatus: null,
    projectPeriod: null,
    projectSupportPeriod: null,
    projectType: null,
    projectBillingTime: null,
    projectSupportType: ProjectSupportType.Project,
    isTest: false,
    beginDate: null,
    endDate: null,
  });

  const dispatchBusy = useBusy();
  const dispatchAlert = useAlert();
  const navigate = useNavigate();
  const { id } = useParams();
  const { t } = useTranslation();

  // Keep current selections visible when they match the typed name; otherwise show API hits
  const managerOptions = useMemo(() => {
    const fromApi = searchByName.filter((u) => u.id !== selectedKullanici?.id);
    if (!managerSearch.trim()) {
      return selectedKullanici ? [selectedKullanici, ...fromApi] : fromApi;
    }
    const selectedMatch =
      selectedKullanici && matchesUserSearch(selectedKullanici, managerSearch)
        ? [selectedKullanici]
        : [];
    return [...selectedMatch, ...fromApi];
  }, [selectedKullanici, searchByName, managerSearch]);

  const employeeOptions = useMemo(() => {
    const fromApi = searchByName.filter((u) => !selectedUsers.some((s) => s.id === u.id));
    if (!employeeSearch.trim()) {
      return [...selectedUsers, ...fromApi];
    }
    const selectedMatches = selectedUsers.filter((user) =>
      matchesUserSearch(user, employeeSearch),
    );
    return [...selectedMatches, ...fromApi];
  }, [selectedUsers, searchByName, employeeSearch]);

  // ─── Data fetching ──────────────────────────────────────────────────────────

  const handleSearchByName = (value: string) => {
    if (searchTimeoutRef.current) {
      clearTimeout(searchTimeoutRef.current);
      searchTimeoutRef.current = null;
    }

    const trimmed = value.trim();
    if (trimmed === "") {
      searchRequestIdRef.current += 1;
      setSearchByName([]);
      return;
    }

    searchTimeoutRef.current = setTimeout(async () => {
      const requestId = ++searchRequestIdRef.current;
      try {
        const conf = getConfiguration();
        const api = new UserApi(conf);
        const data = await api.apiUserGetAllUsersAsyncWitNameGet(trimmed);
        if (requestId !== searchRequestIdRef.current) return;
        setSearchByName(Array.isArray(data.data) ? data.data : []);
      } catch (error) {
        if (requestId !== searchRequestIdRef.current) return;
        console.log("error", error);
        setSearchByName([]);
      }
    }, 250);
  };

  useEffect(() => {
    return () => {
      if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
    };
  }, []);

  const fetchProjectData = async () => {
    try {
      dispatchBusy({ isBusy: true });
      const conf = getConfiguration();
      const api = new TicketProjectsApi(conf);
      const data = await api.apiTicketProjectsIdGet(id);
      const loaded = data.data as TicketProjectsListDto;
      const effortSummary = effortSummaryRef.current;
      setIsBillingTimeLocked(effortSummary.hasAnyEffort);
      setProjectData({
        ...loaded,
        projectSupportType: loaded.projectSupportType ?? ProjectSupportType.Project,
        projectBillingTime: effortSummary.hasAnyEffort
          ? effortSummary.totalDays
          : loaded.projectBillingTime,
        isTest: loaded.isTest ?? false,
        beginDate: toDateInputValue(loaded.beginDate) || null,
        endDate: toDateInputValue(loaded.endDate) || null,
      });
      setSelectedKullanici(data.data.manager);
      setSelectionKullaniciId(data.data.managerId);
      setSelectedUsers(data.data.users);
      setSelectionUserIds(data.data.users.map((user: any) => user.id));
    } catch {
      dispatchAlert({ message: "Proje bilgileri getirilirken hata oluştu.", type: "Error" });
    } finally {
      dispatchBusy({ isBusy: false });
    }
  };

  const fetchCompanyData = async () => {
    try {
      dispatchBusy({ isBusy: true });
      const conf = getConfiguration();
      const api = new WorkCompanyApi(conf);
      const data = await api.apiWorkCompanyGetAssingListGet();
      setCompanies(data.data as any);
    } catch {
      dispatchAlert({ message: "Veriler getirilirken hata oluştu.", type: "Error" });
    } finally {
      dispatchBusy({ isBusy: false });
    }
  };

  const fetchModuleData = async () => {
    try {
      dispatchBusy({ isBusy: true });
      const conf = getConfiguration();
      const api = new ModuleApi(conf);
      const data = await api.apiModuleGetActiveModulesGet();
      setModules(data.data as any);
    } catch {
      dispatchAlert({ message: "Modül verileri getirilirken hata oluştu.", type: "Error" });
    } finally {
      dispatchBusy({ isBusy: false });
    }
  };

  const fetchProjectsData = async () => {
    try {
      dispatchBusy({ isBusy: true });
      const conf = getConfiguration();
      const api = new TicketProjectsApi(conf);
      const data = await api.apiTicketProjectsGetActiveProjectsOnlyNameGet();
      setProjects(data.data as any);
    } catch {
      dispatchAlert({ message: "Projeler getirilirken hata oluştu.", type: "Error" });
    } finally {
      dispatchBusy({ isBusy: false });
    }
  };

  useEffect(() => {
    fetchModuleData();
    fetchCompanyData();
    fetchProjectsData();
  }, []);

  useEffect(() => {
    if (id) return undefined;

    let cancelled = false;
    const loadSystemAdmin = async () => {
      try {
        const response = await axiosInstance.get<boolean>("/api/User/checkIsSystemAdmin");
        if (!cancelled) setIsSystemAdmin(response.data === true);
      } catch {
        if (!cancelled) setIsSystemAdmin(false);
      }
    };

    void loadSystemAdmin();
    return () => {
      cancelled = true;
    };
  }, [id]);

  useEffect(() => {
    if (id && companies.length > 0) fetchProjectData();
  }, [id, companies]);

  // ─── Submit handlers ────────────────────────────────────────────────────────

  const handleCreateProject = async () => {
    if (projectData.name === "" || projectData.workCompany === null) {
      dispatchAlert({ message: "Proje adı ve müşteri alanları zorunludur.", type: "Error" });
      return;
    }
    const beginDate = toNullableDatePayload(projectData.beginDate);
    const endDate = toNullableDatePayload(projectData.endDate);
    if (beginDate && endDate && endDate < beginDate) {
      dispatchAlert({
        message: "Bitiş tarihi başlangıç tarihinden önce olamaz.",
        type: "Error",
      });
      return;
    }
    try {
      dispatchBusy({ isBusy: true });
      const conf = getConfiguration();
      const api = new TicketProjectsApi(conf);
      const created = await api.apiTicketProjectsPost({
        ...projectData,
        projectSupportType: projectData.projectSupportType ?? ProjectSupportType.Project,
        isTest: projectData.isTest ?? false,
        beginDate,
        endDate,
        manager: selectedKullanici,
        managerId: selectionKullaniciId,
        userIds: selectionUserIds,
      });

      const createdId = extractCreatedTicketProjectId(created);
      if (pendingSubProjects.length > 0) {
        if (!createdId) {
          dispatchAlert({
            message: "Proje eklendi ancak alt projeler kaydedilemedi.",
            type: "Error",
          });
          navigate("/ticketProjects");
          return;
        }

        for (const item of pendingSubProjects) {
          await createTicketSubProject({
            ticketProjectId: createdId,
            name: item.name,
            userIds: item.userIds,
            moduleIds: item.moduleIds,
            effortDuration: item.effortDuration,
            projectSubSupportType: resolveSubProjectSupportType(item.projectSubSupportType),
            hasVesaconsUsers: Boolean(item.hasVesaconsUsers),
            beginDate: item.beginDate ?? null,
            endDate: item.endDate ?? null,
            isActive: item.isActive !== false,
            isCompleted: Boolean(item.isCompleted),
          });
        }
      }

      dispatchAlert({ message: "Proje eklendi", type: "Success" });
      navigate("/ticketProjects");
    } catch (error) {
      dispatchAlert({ message: error?.toString(), type: "Error" });
    } finally {
      dispatchBusy({ isBusy: false });
    }
  };

  const handleUpdateProject = async () => {
    if (projectData.name === "" || projectData.workCompany === null) {
      dispatchAlert({ message: "Proje adı ve müşteri alanları zorunludur.", type: "Error" });
      return;
    }
    const beginDate = toNullableDatePayload(projectData.beginDate);
    const endDate = toNullableDatePayload(projectData.endDate);
    if (beginDate && endDate && endDate < beginDate) {
      dispatchAlert({
        message: "Bitiş tarihi başlangıç tarihinden önce olamaz.",
        type: "Error",
      });
      return;
    }
    try {
      dispatchBusy({ isBusy: true });
      const conf = getConfiguration();
      const api = new TicketProjectsApi(conf);
      await api.apiTicketProjectsPut({
        ...projectData,
        projectSupportType: projectData.projectSupportType ?? ProjectSupportType.Project,
        isTest: projectData.isTest ?? false,
        beginDate,
        endDate,
        managerId: selectionKullaniciId,
        userIds: selectionUserIds,
        id,
      } as any);
      dispatchAlert({ message: "Proje güncellendi", type: "Success" });
      navigate("/ticketProjects");
    } catch (error) {
      dispatchAlert({ message: error?.toString(), type: "Error" });
    } finally {
      dispatchBusy({ isBusy: false });
    }
  };

  // ─── Helpers ────────────────────────────────────────────────────────────────

  const handleEffortSummaryChange = useCallback((summary: EffortSummary) => {
    effortSummaryRef.current = summary;
    setIsBillingTimeLocked(summary.hasAnyEffort);
    if (!summary.hasAnyEffort) return;

    setProjectData((prev) => {
      if (prev.projectBillingTime === summary.totalDays) return prev;
      return { ...prev, projectBillingTime: summary.totalDays };
    });
  }, []);

  const handleSubcontractorCompanyChange = (value: string) => {
    setProjectData({
      ...projectData,
      subcontractorCompanyId: value || null,
    });
  };

  const handleClearSubcontractorCompany = () => {
    setProjectData({ ...projectData, subcontractorCompanyId: null });
  };

  const handleDownloadProjectExcelTemplate = async () => {
    try {
      dispatchBusy({ isBusy: true });
      await downloadProjectImportTemplate();
    } catch {
      dispatchAlert({ message: "Excel indirilirken hata oluştu.", type: "Error" });
    } finally {
      dispatchBusy({ isBusy: false });
    }
  };

  const handlePickProjectExcel = () => {
    excelInputRef.current?.click();
  };

  const handleUploadProjectExcel = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    if (!isProjectImportTemplateFile(file.name)) {
      dispatchAlert({
        message: "Yalnızca indirilen Müşteri Proje ve Alt Proje Listesi.xlsx dosyası yüklenebilir.",
        type: "Error",
      });
      return;
    }

    try {
      dispatchBusy({ isBusy: true });
      const result = await uploadProjectImportTemplate(file);
      const parts = [
        result.updatedCompanyCount > 0 ? `${result.updatedCompanyCount} şirket güncellendi` : null,
        result.createdProjectCount > 0 ? `${result.createdProjectCount} proje eklendi` : null,
        result.updatedProjectCount > 0 ? `${result.updatedProjectCount} proje güncellendi` : null,
        result.createdSubProjectCount > 0 ? `${result.createdSubProjectCount} alt proje eklendi` : null,
      ].filter(Boolean);

      dispatchAlert({
        message: parts.length > 0 ? parts.join(", ") + "." : "Excel işlendi; değişiklik yok.",
        type: "Success",
      });
      navigate("/ticketProjects");
    } catch (error) {
      dispatchAlert({ message: readProjectImportError(error), type: "Error" });
    } finally {
      dispatchBusy({ isBusy: false });
    }
  };

  const handleRemoveEmployee = (userId: string) => {
    const newUsers = selectedUsers.filter((u) => u.id !== userId);
    setSelectedUsers(newUsers);
    setSelectionUserIds(newUsers.map((u) => u.id));
  };

  const handleToggleEmployee = (user: UserAppDto) => {
    if (!user.id) return;
    const isSelected = selectionUserIds.includes(user.id);
    if (isSelected) {
      handleRemoveEmployee(user.id);
    } else {
      setSelectedUsers((prev) => [...prev, user]);
      setSelectionUserIds((prev) => [...prev, user.id as string]);
    }
  };

  // ─── Render ─────────────────────────────────────────────────────────────────

  return (
    <DashboardLayout>
      <DashboardNavbar />

      <div className="mt-3 rounded-xl bg-card ring-1 ring-foreground/10">
        <div className="p-6">

          {/* ── Header ──────────────────────────────────────────────── */}
          <div className="mb-6 flex items-center justify-between gap-4">
            <h4 className="text-2xl font-bold text-foreground">
              {id ? "Proje Düzenle" : "Proje Oluştur"}
            </h4>
            {!id && (
              <div className="flex items-center gap-2">
                {isSystemAdmin && (
                  <>
                    <input
                      ref={excelInputRef}
                      type="file"
                      accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                      className="hidden"
                      aria-label="Proje Excel dosyası seç"
                      onChange={handleUploadProjectExcel}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      onClick={handlePickProjectExcel}
                      aria-label="Excel yükle"
                    >
                      <FileUp className="size-4" />
                      Excel Yükle
                    </Button>
                  </>
                )}
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleDownloadProjectExcelTemplate}
                  aria-label="Müşteri, proje ve alt proje Excel indir"
                >
                  <FileSpreadsheet className="size-4" />
                  Excel İndir
                </Button>
              </div>
            )}
          </div>

          <div className="mb-6 space-y-2">
            <Label id="project-support-type-label">Proje Tipi</Label>
            <RadioGroup
              value={String(projectData.projectSupportType ?? ProjectSupportType.Project)}
              onValueChange={(value) =>
                setProjectData({
                  ...projectData,
                  projectSupportType: Number(value) as ProjectSupportTypes,
                })
              }
              className="flex flex-wrap gap-2"
              aria-labelledby="project-support-type-label"
            >
              {projectSupportTypeOptions.map((option) => {
                const isSelected =
                  (projectData.projectSupportType ?? ProjectSupportType.Project) === option.value;
                return (
                  <label
                    key={option.value}
                    htmlFor={`project-support-type-${option.value}`}
                    className={cn(
                      "inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium transition-colors",
                      isSelected
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-input bg-transparent text-foreground hover:bg-muted/50",
                    )}
                  >
                    <RadioGroupItem
                      value={String(option.value)}
                      id={`project-support-type-${option.value}`}
                      aria-label={option.label}
                    />
                    {option.label}
                  </label>
                );
              })}
            </RadioGroup>
          </div>

          {/* ── Two-column form grid ─────────────────────────────────── */}
          <div className="grid grid-cols-1 gap-x-8 gap-y-5 sm:grid-cols-2">

            {/* ── LEFT COLUMN ─────────────────────────────────────────── */}
            <div className="space-y-5">

              {/* Proje Tanımı */}
              <div className="space-y-1.5">
                <Label htmlFor="project-name">Proje Tanımı</Label>
                <Input
                  id="project-name"
                  type="text"
                  placeholder="Proje tanımı giriniz"
                  value={projectData?.name || ""}
                  onChange={(e) => setProjectData({ ...projectData, name: e.target.value })}
                />
              </div>

              {/* Üstlenici firma */}
              <div className="space-y-1.5">
                <Label htmlFor="subcontractor-company">Üstlenici firma</Label>
                <div className="flex items-center gap-2">
                  <Select
                    value={projectData.subcontractorCompanyId || undefined}
                    onValueChange={handleSubcontractorCompanyChange}
                  >
                    <SelectTrigger id="subcontractor-company" className="w-full min-w-0 flex-1" aria-label="Üstlenici firma">
                      <SelectValue placeholder="Üstlenici firma seçiniz" />
                    </SelectTrigger>
                    <SelectContent>
                      {companies.map((c) => (
                        <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {projectData.subcontractorCompanyId && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="shrink-0"
                      aria-label="Üstlenici firmayı temizle"
                      onClick={handleClearSubcontractorCompany}
                    >
                      <X className="size-4" />
                    </Button>
                  )}
                </div>
              </div>

              {/* Müşteri */}
              <div className="space-y-1.5">
                <Label>Müşteri</Label>
                <Select
                  value={projectData.workCompanyId ?? ""}
                  onValueChange={(value) => {
                    const company = companies.find((c) => c.id === value) ?? null;
                    setProjectData({ ...projectData, workCompanyId: value || null, workCompany: company });
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Müşteri seçiniz" />
                  </SelectTrigger>
                  <SelectContent>
                    {companies.map((c) => (
                      <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Başlangıç / Bitiş Tarihi */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="project-begin-date">Başlangıç Tarihi</Label>
                  <Input
                    id="project-begin-date"
                    type="date"
                    value={toDateInputValue(projectData.beginDate)}
                    onChange={(e) =>
                      setProjectData({
                        ...projectData,
                        beginDate: toNullableDatePayload(e.target.value),
                      })
                    }
                    aria-label="Başlangıç tarihi"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="project-end-date">Bitiş Tarihi</Label>
                  <Input
                    id="project-end-date"
                    type="date"
                    value={toDateInputValue(projectData.endDate)}
                    min={toDateInputValue(projectData.beginDate) || undefined}
                    onChange={(e) =>
                      setProjectData({
                        ...projectData,
                        endDate: toNullableDatePayload(e.target.value),
                      })
                    }
                    aria-label="Bitiş tarihi"
                  />
                </div>
              </div>

              {/* Proje Sorumlusu — single user search (Popover + Command) */}
              <div className="space-y-1.5">
                <Label>Proje Sorumlusu</Label>
                <Popover
                  open={managerOpen}
                  onOpenChange={(open) => {
                    setManagerOpen(open);
                    if (!open) { setManagerSearch(""); setSearchByName([]); }
                  }}
                >
                  <PopoverTrigger asChild>
                    <button type="button" aria-expanded={managerOpen} className={searchTriggerCls}>
                      {selectedKullanici ? (
                        <span className="flex items-center gap-2 truncate">
                          <img
                            className="size-6 shrink-0 rounded-full object-cover"
                            src={`data:image/png;base64,${selectedKullanici.photo}`}
                            alt={selectedKullanici.firstName}
                          />
                          <span className="truncate">
                            {selectedKullanici.firstName} {selectedKullanici.lastName}
                          </span>
                        </span>
                      ) : (
                        <span className="text-muted-foreground">
                          {t("ns1:DepartmentPage.DepartmentDetail.IsimAratin")}
                        </span>
                      )}
                      <span className="flex shrink-0 items-center gap-0.5">
                        {selectedKullanici && (
                          <span
                            role="button"
                            tabIndex={0}
                            aria-label="Temizle"
                            className="rounded p-0.5 hover:bg-muted"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedKullanici(undefined);
                              setSelectionKullaniciId(undefined);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                e.stopPropagation();
                                setSelectedKullanici(undefined);
                                setSelectionKullaniciId(undefined);
                              }
                            }}
                          >
                            <X className="size-3 text-muted-foreground" />
                          </span>
                        )}
                        <ChevronDown className="size-4 text-muted-foreground" />
                      </span>
                    </button>
                  </PopoverTrigger>
                  <PopoverContent className="w-80 p-0" align="start" side="bottom" avoidCollisions={false}>
                    <Command shouldFilter={false} filter={() => 1}>
                      <CommandInput
                        placeholder={t("ns1:DepartmentPage.DepartmentDetail.IsimAratin")}
                        value={managerSearch}
                        onValueChange={(v) => { setManagerSearch(v); handleSearchByName(v); }}
                      />
                      <CommandList>
                        <CommandEmpty>
                          {managerSearch.trim()
                            ? "Kullanıcı bulunamadı"
                            : t("ns1:DepartmentPage.DepartmentDetail.IsimAratin")}
                        </CommandEmpty>
                        <CommandGroup>
                          {managerOptions.map((user) => (
                            <CommandItem
                              key={user.id}
                              value={getUserCommandValue(user)}
                              data-checked={selectionKullaniciId === user.id}
                              onSelect={() => {
                                setSelectedKullanici(user);
                                setSelectionKullaniciId(user.id);
                                setManagerOpen(false);
                                setManagerSearch("");
                                setSearchByName([]);
                              }}
                            >
                              <img
                                className="size-8 shrink-0 rounded-full object-cover"
                                src={`data:image/png;base64,${user.photo}`}
                                alt={user.firstName}
                              />
                              <div className="flex min-w-0 flex-col">
                                <span className="truncate text-sm font-medium">
                                  {user.firstName} {user.lastName}
                                </span>
                                <span className="truncate text-xs text-muted-foreground">{user.email}</span>
                              </div>
                            </CommandItem>
                          ))}
                        </CommandGroup>
                      </CommandList>
                    </Command>
                  </PopoverContent>
                </Popover>
              </div>

              {/* Proje Çalışanları — multi user search (Popover + Command) */}
              <div className="space-y-1.5">
                <Label>Proje Çalışanları</Label>
                <Popover
                  open={employeesOpen}
                  onOpenChange={(open) => {
                    setEmployeesOpen(open);
                    if (!open) { setEmployeeSearch(""); setSearchByName([]); }
                  }}
                >
                  <PopoverTrigger asChild>
                    {/* Chips trigger */}
                    <div
                      role="button"
                      tabIndex={0}
                      aria-expanded={employeesOpen}
                      aria-label="Proje çalışanları seç"
                      className="flex min-h-8 w-full flex-wrap items-center gap-1 rounded-lg border border-input bg-transparent px-2.5 py-1.5 text-sm transition-colors hover:bg-muted/50 focus-visible:border-ring focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50 cursor-pointer"
                      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") setEmployeesOpen(true); }}
                    >
                      {selectedUsers.length === 0 ? (
                        <span className="text-muted-foreground">
                          {t("ns1:DepartmentPage.DepartmentDetail.IsimAratin")}
                        </span>
                      ) : (
                        selectedUsers.map((user) => (
                          <span
                            key={user.id}
                            className="flex items-center gap-1 rounded-md bg-muted px-1.5 py-0.5 text-xs font-medium"
                          >
                            {user.firstName} {user.lastName}
                            <button
                              type="button"
                              aria-label={`${user.firstName} ${user.lastName} kaldır`}
                              className="rounded hover:text-destructive"
                              onClick={(e) => { e.stopPropagation(); handleRemoveEmployee(user.id); }}
                            >
                              <X className="size-3" />
                            </button>
                          </span>
                        ))
                      )}
                      <ChevronDown className="ml-auto size-4 shrink-0 text-muted-foreground" />
                    </div>
                  </PopoverTrigger>
                  <PopoverContent className="w-80 p-0" align="start" side="bottom" avoidCollisions={false}>
                    <Command shouldFilter={false} filter={() => 1}>
                      <CommandInput
                        placeholder={t("ns1:DepartmentPage.DepartmentDetail.IsimAratin")}
                        value={employeeSearch}
                        onValueChange={(v) => { setEmployeeSearch(v); handleSearchByName(v); }}
                      />
                      <CommandList>
                        <CommandEmpty>
                          {employeeSearch.trim()
                            ? "Kullanıcı bulunamadı"
                            : t("ns1:DepartmentPage.DepartmentDetail.IsimAratin")}
                        </CommandEmpty>
                        <CommandGroup>
                          {employeeOptions.map((user) => (
                            <CommandItem
                              key={user.id}
                              value={getUserCommandValue(user)}
                              data-checked={Boolean(user.id && selectionUserIds.includes(user.id))}
                              onSelect={() => handleToggleEmployee(user)}
                            >
                              <img
                                className="size-8 shrink-0 rounded-full object-cover"
                                src={`data:image/png;base64,${user.photo}`}
                                alt={user.firstName}
                              />
                              <div className="flex min-w-0 flex-col">
                                <span className="truncate text-sm font-medium">
                                  {user.firstName} {user.lastName}
                                </span>
                                <span className="truncate text-xs text-muted-foreground">{user.email}</span>
                              </div>
                            </CommandItem>
                          ))}
                        </CommandGroup>
                      </CommandList>
                    </Command>
                  </PopoverContent>
                </Popover>
              </div>

              {/* Modül */}
              <div className="space-y-1.5">
                <Label>Modül</Label>
                <Select
                  value={projectData.moduleId ?? ""}
                  onValueChange={(value) => {
                    const mod = modules.find((m) => m.id === value) ?? null;
                    setProjectData({ ...projectData, moduleId: value || null, module: mod });
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Modül seçiniz" />
                  </SelectTrigger>
                  <SelectContent>
                    {modules.map((m) => (
                      <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Masraf Durumu */}
              <div className="space-y-1.5">
                <Label htmlFor="cost-status">Masraf Durumu</Label>
                <Input
                  id="cost-status"
                  type="text"
                  placeholder="Masraf durumu giriniz"
                  value={projectData?.costStatus || ""}
                  onChange={(e) => setProjectData({ ...projectData, costStatus: e.target.value })}
                />
              </div>

              {/* Anlaşılan Sözleşme Eforu */}
              <div className="space-y-1.5">
                <Label htmlFor="project-billing-time">Anlaşılan Sözleşme Eforu (gün)</Label>
                <Input
                  id="project-billing-time"
                  type="number"
                  min={0}
                  step="0.01"
                  placeholder="Gün giriniz"
                  value={projectData?.projectBillingTime ?? ""}
                  disabled={isBillingTimeLocked}
                  readOnly={isBillingTimeLocked}
                  onChange={(e) => {
                    if (isBillingTimeLocked) return;
                    const raw = e.target.value;
                    setProjectData({
                      ...projectData,
                      projectBillingTime: raw === "" ? null : Number(raw),
                    });
                  }}
                  aria-label="Anlaşılan Sözleşme Eforu (gün)"
                  aria-readonly={isBillingTimeLocked}
                  aria-describedby={isBillingTimeLocked ? "project-billing-time-hint" : undefined}
                />
                {isBillingTimeLocked && (
                  <p id="project-billing-time-hint" className="text-xs text-muted-foreground">
                    Alt proje eforlarından otomatik hesaplandı.
                  </p>
                )}
              </div>
            </div>

            {/* ── RIGHT COLUMN ────────────────────────────────────────── */}
            <div className="space-y-5">

              {/* Proje Alt Tanımı */}
              <div className="space-y-1.5">
                <Label htmlFor="sub-project">Proje Alt Tanımı</Label>
                <Input
                  id="sub-project"
                  type="text"
                  placeholder="Proje alt tanımı giriniz"
                  value={projectData?.subProjectName || ""}
                  onChange={(e) => setProjectData({ ...projectData, subProjectName: e.target.value })}
                />
              </div>

              {/* Açıklama */}
              <div className="space-y-1.5">
                <Label htmlFor="description">Açıklama</Label>
                <Input
                  id="description"
                  type="text"
                  placeholder="Açıklama giriniz"
                  value={projectData?.description || ""}
                  onChange={(e) => setProjectData({ ...projectData, description: e.target.value })}
                />
              </div>

              {/* Riskler */}
              <div className="space-y-1.5">
                <Label htmlFor="risks">Riskler</Label>
                <Input
                  id="risks"
                  type="text"
                  placeholder="Riskleri giriniz"
                  value={projectData?.risks || ""}
                  onChange={(e) => setProjectData({ ...projectData, risks: e.target.value })}
                />
              </div>

              {/* Kaynak Ve Raporlar */}
              <div className="space-y-1.5">
                <Label htmlFor="reports-url">Kaynak Ve Raporlar</Label>
                <Input
                  id="reports-url"
                  type="text"
                  placeholder="URL giriniz"
                  value={projectData?.reportsUrl || ""}
                  onChange={(e) => setProjectData({ ...projectData, reportsUrl: e.target.value })}
                />
              </div>

              {/* Durum */}
              <div className="space-y-1.5">
                <Label>Aktif/Pasif</Label>
                <Select
                  value={projectData?.isActive ? "Aktif" : "Pasif"}
                  onValueChange={(value) => setProjectData({ ...projectData, isActive: value === "Aktif" })}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Aktif">Aktif</SelectItem>
                    <SelectItem value="Pasif">Pasif</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2">
                <Label htmlFor="project-is-test" className="cursor-pointer font-normal">
                  Test verisi
                </Label>
                <Switch
                  id="project-is-test"
                  checked={projectData.isTest ?? false}
                  onCheckedChange={(checked) =>
                    setProjectData({ ...projectData, isTest: checked === true })
                  }
                  aria-label="Test verisi"
                />
              </div>

              {/* Proje Tipi */}
              <div className="space-y-1.5">
                <Label>Proje Durumu</Label>
                <Select
                  value={projectData.projectType != null ? String(projectData.projectType) : ""}
                  onValueChange={(value) =>
                    setProjectData({
                      ...projectData,
                      projectType: value === "" ? null : (Number(value) as ProjectTypes),
                    })
                  }
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Proje Durumu Seçiniz" />
                  </SelectTrigger>
                  <SelectContent>
                    {projectTypeOptions.map((option) => (
                      <SelectItem key={option.value} value={String(option.value)}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Proje Süresi */}
              <div className="space-y-1.5">
                <Label htmlFor="project-period">Proje Süresi</Label>
                <Input
                  id="project-period"
                  type="text"
                  placeholder="Proje süresini giriniz"
                  value={projectData?.projectPeriod || ""}
                  onChange={(e) => setProjectData({ ...projectData, projectPeriod: e.target.value })}
                />
              </div>

              {/* Proje Destek Süresi */}
              <div className="space-y-1.5">
                <Label htmlFor="support-period">Proje Destek Süresi</Label>
                <Input
                  id="support-period"
                  type="text"
                  placeholder="Destek süresini giriniz"
                  value={projectData?.projectSupportPeriod || ""}
                  onChange={(e) => setProjectData({ ...projectData, projectSupportPeriod: e.target.value })}
                />
              </div>

              {/* Copy from another project (only for new projects) */}
              {!id && (
                <div className="space-y-4">
                  <div className="flex items-center gap-2">
                    <Checkbox
                      id="copy-project"
                      checked={copyFromAnotherProject}
                      onCheckedChange={(checked) => setCopyFromAnotherProject(checked === true)}
                    />
                    <Label htmlFor="copy-project" className="cursor-pointer font-normal">
                      Proje görevlerini başka bir projeden kopyalamak istiyorum
                    </Label>
                  </div>

                  {copyFromAnotherProject && (
                    <div className="space-y-4 pl-6">
                      <div className="space-y-1.5">
                        <Label>Kaynak Proje</Label>
                        <Select
                          value={projectData.copiedProjectId ?? ""}
                          onValueChange={(value) =>
                            setProjectData({ ...projectData, copiedProjectId: value || null })
                          }
                        >
                          <SelectTrigger className="w-full">
                            <SelectValue placeholder="Görevlerini kopyalamak istediğiniz projeyi seçin" />
                          </SelectTrigger>
                          <SelectContent>
                            {projects.map((p) => (
                              <SelectItem key={p.id} value={p.id}>
                                {p.name} - {p.subProjectName}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="flex items-center gap-2">
                        <Checkbox
                          id="copy-users"
                          checked={projectData.isUserCopied ?? false}
                          onCheckedChange={(checked) =>
                            setProjectData({ ...projectData, isUserCopied: checked === true })
                          }
                        />
                        <Label htmlFor="copy-users" className="cursor-pointer font-normal">
                          Görev çalışanlarını da kopyala.
                        </Label>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="mt-8 w-full">
            <TicketSubProjectsSection
              ticketProjectId={id}
              modules={modules}
              projectUsers={selectedUsers ?? []}
              projectSupportType={projectData.projectSupportType ?? ProjectSupportType.Project}
              onDraftChange={setPendingSubProjects}
              onEffortSummaryChange={handleEffortSummaryChange}
            />
          </div>

          {id && (
            <div className="mt-8 border-t border-border pt-6">
              <ActivityFieldRulesSection ticketProjectId={id} />
            </div>
          )}

          {/* ── Action buttons ───────────────────────────────────────── */}
          <div className="mt-8 flex items-center justify-end gap-3 border-t border-border pt-6">
            <Button variant="outline" onClick={() => navigate("/ticketProjects")}>
              İptal
            </Button>
            <Button
              className="bg-linear-to-tr from-cyan-400 to-blue-500 text-white shadow-md hover:opacity-90"
              onClick={id ? handleUpdateProject : handleCreateProject}
            >
              {id ? "Güncelle" : "Kaydet"}
            </Button>
            {id && projectData.isActive && (
              <Button
                variant="secondary"
                disabled={!projectData.isActive || !projectData.managerId}
                onClick={() =>
                  navigate("/projectmanagement", {
                    state: {
                      projectId: projectData.id,
                      workCompany: projectData.workCompany,
                      showTest: true,
                    },
                  })
                }
              >
                Proje Yönetimine Git
                <ArrowRight className="size-4" />
              </Button>
            )}
          </div>

        </div>
      </div>
    </DashboardLayout>
  );
}

export default CreateTicketProject;
