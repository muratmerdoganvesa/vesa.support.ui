import { useRef, useEffect, useState, useMemo, type ChangeEvent } from "react";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import { ensureSyncfusionLicense } from "utils/syncfusionInit";
import {
  GanttComponent,
  ColumnDirective,
  ColumnsDirective,
  Edit,
  ExcelExport,
  Filter,
  Inject,
  PdfExport,
  Reorder,
  Resize,
  Selection,
  Sort,
  TaskFieldsModel,
  Toolbar,
  DayMarkers,
  EditSettingsModel,
  PdfExportProperties,
  ColumnMenu,
  RowDD,
  ContextMenu,
  ContextMenuItem,
  LabelSettingsModel,
  EditDialogFieldsDirective,
  EditDialogFieldDirective,
  ResourceFieldsModel,
  EditDialogFieldSettingsModel,
  DialogFieldType,
  AddDialogFieldSettingsModel,
  AddDialogFieldsDirective,
  AddDialogFieldDirective,
} from "@syncfusion/ej2-react-gantt";
import { PdfFontStyle, PdfTrueTypeFont } from "@syncfusion/ej2-pdf-export";
import { MultiSelect } from "@syncfusion/ej2-dropdowns";
import { L10n } from "@syncfusion/ej2-base";
import "@syncfusion/ej2-base/styles/material.css";
import "@syncfusion/ej2-buttons/styles/material.css";
import "@syncfusion/ej2-calendars/styles/material.css";
import "@syncfusion/ej2-dropdowns/styles/material.css";
import "@syncfusion/ej2-inputs/styles/material.css";
import "@syncfusion/ej2-lists/styles/material.css";
import "@syncfusion/ej2-navigations/styles/material.css";
import "@syncfusion/ej2-popups/styles/material.css";
import "@syncfusion/ej2-splitbuttons/styles/material.css";
import "@syncfusion/ej2-layouts/styles/material.css";
import "@syncfusion/ej2-grids/styles/material.css";
import "@syncfusion/ej2-treegrid/styles/material.css";
import "@syncfusion/ej2-react-gantt/styles/material.css";

ensureSyncfusionLicense();
import { ArrowLeft, ChevronRight, MessageSquare, FolderKanban, Users } from "lucide-react";
import { cn } from "lib/utils";
import ProjectStatsPanel from "../projectDashboard/components/ProjectStatsPanel";
import { buildProjectGanttStats } from "../projectDashboard/utils/buildGanttWorkload";
import PersonnelStatsView from "./PersonnelStatsView";
import { Card as ShadcnCard } from "components/ui/card";
import { Button } from "components/ui/button";
import {
  Dialog as ShadcnDialog,
  DialogContent as ShadcnDialogContent,
  DialogHeader as ShadcnDialogHeader,
  DialogTitle as ShadcnDialogTitle,
  DialogFooter as ShadcnDialogFooter,
} from "components/ui/dialog";
import {
  Select as ShadcnSelect,
  SelectTrigger as ShadcnSelectTrigger,
  SelectValue as ShadcnSelectValue,
  SelectContent as ShadcnSelectContent,
  SelectItem as ShadcnSelectItem,
} from "components/ui/select";
import { Switch as ShadcnSwitch } from "components/ui/switch";
import {
  Tooltip as ShadcnTooltip,
  TooltipProvider as ShadcnTooltipProvider,
  TooltipTrigger as ShadcnTooltipTrigger,
  TooltipContent as ShadcnTooltipContent,
} from "components/ui/tooltip";
import { Input } from "components/ui/input";
import { Label } from "components/ui/label";

import getConfiguration from "confiuration";
import {
  ModuleApi,
  ProjectTasksApi,
  ProjectTasksInsertDto,
  ProjectTasksUpdateDto,
  ProjectTypes,
  UserAppDtoOnlyNameId,
  WorkCompanyDto,
} from "api/generated";
import { fetchMyGanttTasks } from "layouts/pages/myUserProjects/api";
import {
  fetchTicketSubProjectsByProject,
  type TicketSubProjectDto,
} from "layouts/pages/ticketProjects/api/ticketSubProjectsApi";
import {
  getProjectStatusLabel,
  projectTypeOptions,
} from "layouts/pages/ticketProjects/projectTypeHelpers";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useBusy } from "layouts/pages/hooks/useBusy";
import { useAlert } from "layouts/pages/hooks/useAlert";
import { font, photoBase64 } from "./font";
import { ExcelExportProperties } from "@syncfusion/ej2-grids";
import {
  isExcelImportFileName,
  parseProjectTaskNamesFromExcel,
} from "./excelTaskImport";
import "./styles.css";

/** Syncfusion Gantt diyalog / buton metinleri (locale=en-US üzerine TR) */
L10n.load({
  "en-US": {
    gantt: {
      generalTab: "Genel",
      customTab: "Özel",
      writeNotes: "Not yazın",
      addDialogTitle: "Yeni Görev",
      editDialogTitle: "Görev Bilgisi",
      saveButton: "Kaydet",
      cancel: "İptal",
      delete: "Sil",
      add: "Ekle",
      edit: "Düzenle",
      update: "Güncelle",
      resourceName: "Kaynaklar",
      dependency: "Bağımlılık",
      notes: "Notlar",
      days: "gün",
      day: "gün",
    },
  },
});

/** Genel sekmede gösterilecek alanlar — TaskID bilinçli olarak hariç */
const GANTT_GENERAL_DIALOG_FIELDS = [
  "TaskName",
  "StartDate",
  "Duration",
  "EndDate",
  "Progress",
];

// force css ile rich text editori gizleme
const customStyles = `
  .e-rte-hidden{
    display: none;
  }
`;

/**
 * Syncfusion "Add" string'i getDefaultItems ile eşleşir ve alt menüyü ezdiği için,
 * görünürde aynı Add menüsü için sonuna zero-width karakter eklenir (kütüphane eşleştirmesini atlar).
 * Alt menüde "Child" metni korunur; id ChildPopup olur — böylece tek görev addRecord tetiklenmez, popup kullanılır.
 */
const GANTT_ADD_MENU_LABEL = "Add\u200B";
const GANTT_CHILD_POPUP_MENU_KEY = "ChildPopup";
const GANTT_EXCEL_IMPORT_MENU_KEY = "ExcelImport";
const GANTT_EXCEL_IMPORT_MENU_TEXT = "Excel Import";
const GANTT_INSTANCE_ID = "projectGanttChart";

/** Yeni görevlerde varsayılan başlangıç tarihi olarak bugünün tarihi (saat 00:00). */
const getTodayForGantt = (): Date => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return today;
};

const formatLocalDateForApi = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

/** Syncfusion add dialog ve batch child oluşturma için StartDate/EndDate varsayılanlarını bugüne ayarlar. */
const applyTodayAsDefaultTaskDates = (rowData: any) => {
  if (!rowData) return;
  const today = getTodayForGantt();
  const end = new Date(today);
  end.setDate(end.getDate() + 1);

  rowData.StartDate = today;
  rowData.EndDate = end;
  if (rowData.ganttProperties) {
    rowData.ganttProperties.startDate = new Date(today);
    rowData.ganttProperties.endDate = new Date(end);
  }
  if (rowData.taskData) {
    rowData.taskData.StartDate = today;
    rowData.taskData.EndDate = end;
  }
};

function buildAddMenuWithChildPopup(ganttId: string) {
  const target = ".e-content";
  return {
    text: GANTT_ADD_MENU_LABEL,
    id: `${ganttId}_contextMenu_AddMenu`,
    target,
    iconCss: "e-icons e-add",
    items: [
      {
        text: "Above",
        id: `${ganttId}_contextMenu_Above`,
        target,
        iconCss: "e-icons e-add-above",
      },
      {
        text: "Below",
        id: `${ganttId}_contextMenu_Below`,
        target,
        iconCss: "e-icons e-add-below",
      },
      {
        text: "Child",
        id: `${ganttId}_contextMenu_${GANTT_CHILD_POPUP_MENU_KEY}`,
        target,
      },
      {
        text: "Milestone",
        id: `${ganttId}_contextMenu_Milestone`,
        target,
      },
      {
        text: GANTT_EXCEL_IMPORT_MENU_TEXT,
        id: `${ganttId}_contextMenu_${GANTT_EXCEL_IMPORT_MENU_KEY}`,
        target,
        iconCss: "e-icons e-export-excel",
      },
    ],
  };
}

/** Sağ tık kopyala/yapıştır: yalnızca görev adları ve alt görev hiyerarşisi. */
const GANTT_COPIED_TASKS_STORAGE_KEY = "pm.gantt.copiedTaskNames";
const GANTT_COPY_MENU_ID = "copygantttasks";
const GANTT_PASTE_MENU_ID = "pastegantttasks";
const GANTT_COPY_MENU_TEXT = "Kopyala";
const GANTT_PASTE_MENU_TEXT = "Yapıştır";

type CopiedGanttTaskNode = {
  name: string;
  children: CopiedGanttTaskNode[];
};

function resolveGanttRowTaskId(row: any): number | null {
  const raw =
    row?.taskData?.TaskID ??
    row?.TaskID ??
    row?.ganttProperties?.taskId ??
    row?.taskId;
  const tid = Number(raw);
  return Number.isFinite(tid) ? tid : null;
}

function getDirectChildTasks(taskId: number, tasks: any[]): any[] {
  return tasks
    .filter((t) => !isRootParentId(t.ParentID) && Number(t.ParentID) === taskId)
    .sort((a, b) => Number(a.TaskID) - Number(b.TaskID));
}

function buildCopiedGanttTaskTree(rootTaskId: number, tasks: any[]): CopiedGanttTaskNode | null {
  const root = tasks.find((t) => Number(t.TaskID) === rootTaskId);
  if (!root) return null;

  const buildNode = (task: any): CopiedGanttTaskNode => {
    const tid = Number(task.TaskID);
    const rawName = String(task?.TaskName ?? "").trim();
    return {
      name: rawName.length > 0 ? rawName : "New Task",
      children: getDirectChildTasks(tid, tasks).map(buildNode),
    };
  };

  return buildNode(root);
}

function normalizeCopiedGanttTaskNode(node: unknown): CopiedGanttTaskNode | null {
  if (!node || typeof node !== "object") return null;
  const raw = node as { name?: unknown; children?: unknown };
  const name = typeof raw.name === "string" ? raw.name.trim() : "";
  if (!name) return null;
  const children = Array.isArray(raw.children)
    ? raw.children.map(normalizeCopiedGanttTaskNode).filter((n): n is CopiedGanttTaskNode => n != null)
    : [];
  return { name, children };
}

function readCopiedGanttTasksFromStorage(): CopiedGanttTaskNode[] {
  try {
    const raw = localStorage.getItem(GANTT_COPIED_TASKS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    const list = Array.isArray(parsed) ? parsed : parsed?.tasks;
    if (!Array.isArray(list)) return [];
    return list.map(normalizeCopiedGanttTaskNode).filter((n): n is CopiedGanttTaskNode => n != null);
  } catch {
    return [];
  }
}

function writeCopiedGanttTasksToStorage(nodes: CopiedGanttTaskNode[]) {
  localStorage.setItem(GANTT_COPIED_TASKS_STORAGE_KEY, JSON.stringify(nodes));
}

function countCopiedGanttTaskNodes(nodes: CopiedGanttTaskNode[]): number {
  return nodes.reduce(
    (sum, node) => sum + 1 + countCopiedGanttTaskNodes(node.children ?? []),
    0,
  );
}

function getSelectedGanttTaskIds(gantt: any, fallbackRow: any): number[] {
  const fallbackId = resolveGanttRowTaskId(fallbackRow);
  let ids: number[] = [];
  try {
    const records =
      gantt?.selectionModule?.getSelectedRecords?.() ??
      gantt?.treeGrid?.getSelectedRecords?.() ??
      [];
    if (Array.isArray(records)) {
      ids = records
        .map((r: any) => resolveGanttRowTaskId(r))
        .filter((n: number | null): n is number => n != null);
    }
  } catch {
    /* selection API hazır değil */
  }
  if (ids.length === 0 && fallbackId != null) ids = [fallbackId];
  if (fallbackId != null && !ids.includes(fallbackId)) ids.push(fallbackId);
  return ids;
}

/** Üst görev de seçildiyse alt görevleri ayrı kök olarak kopyalamamak için süz. */
function filterCopyRootTaskIds(selectedIds: number[], tasks: any[]): number[] {
  const selected = new Set(selectedIds);
  const isDescendantOfSelected = (taskId: number): boolean => {
    let cur = tasks.find((t) => Number(t.TaskID) === taskId);
    const seen = new Set<number>();
    while (cur) {
      const pid = cur.ParentID;
      if (isRootParentId(pid)) return false;
      const parentId = Number(pid);
      if (!Number.isFinite(parentId) || seen.has(parentId)) return false;
      if (selected.has(parentId)) return true;
      seen.add(parentId);
      cur = tasks.find((t) => Number(t.TaskID) === parentId);
    }
    return false;
  };
  return selectedIds.filter((id) => !isDescendantOfSelected(id));
}

function collectSubtreeTaskIds(rootId: number, tasks: any[]): Set<number> {
  const ids = new Set<number>([rootId]);
  const walk = (parentId: number) => {
    for (const child of getDirectChildTasks(parentId, tasks)) {
      const cid = Number(child.TaskID);
      if (!Number.isFinite(cid) || ids.has(cid)) continue;
      ids.add(cid);
      walk(cid);
    }
  };
  walk(rootId);
  return ids;
}

function collectDroppedGanttRecords(args: any): any[] {
  if (Array.isArray(args?.data)) return args.data.filter(Boolean);
  if (args?.data) return [args.data];
  if (Array.isArray(args?.modifiedRecords)) return args.modifiedRecords.filter(Boolean);
  return [];
}

function resolveDropParentTaskId(args: any): number | null {
  const position = String(args?.dropPosition ?? "");
  const dropRecord = args?.dropRecord;
  const dropTaskId = resolveGanttRowTaskId(dropRecord);
  if (position === "middleSegment" || position === "child") {
    return dropTaskId;
  }
  const pid =
    dropRecord?.ganttProperties?.parentId ??
    dropRecord?.ParentID ??
    dropRecord?.taskData?.ParentID;
  if (isRootParentId(pid)) return null;
  const n = Number(pid);
  return Number.isFinite(n) ? n : null;
}

function getGanttRecordParentId(rec: any): unknown {
  if (!rec || typeof rec !== "object") return null;
  return (
    rec.ganttProperties?.parentId ??
    rec.taskData?.ParentID ??
    rec.ParentID ??
    rec.parentItem?.taskId
  );
}

function isInvalidGanttParentMove(
  draggedIds: number[],
  newParentId: number | null,
  tasks: any[],
): boolean {
  if (newParentId == null) return false;
  const roots = filterCopyRootTaskIds(draggedIds, tasks);
  for (const id of roots) {
    if (id === newParentId) return true;
    if (collectSubtreeTaskIds(id, tasks).has(newParentId)) return true;
  }
  return false;
}

function resolveTaskStartDate(row: any, existing: any): Date | undefined {
  const candidates = [
    row?.StartDate,
    row?.startDate,
    row?.ganttProperties?.startDate,
    row?.taskData?.StartDate,
    existing?.StartDate,
    existing?.startDate,
  ];
  for (const c of candidates) {
    if (c == null || c === "") continue;
    const d = new Date(c);
    if (!Number.isNaN(d.getTime())) return d;
  }
  return undefined;
}

function resolveTaskEndDate(row: any, existing: any): Date | undefined {
  const candidates = [
    row?.EndDate,
    row?.endDate,
    row?.ganttProperties?.endDate,
    row?.taskData?.EndDate,
    existing?.EndDate,
    existing?.endDate,
  ];
  for (const c of candidates) {
    if (c == null || c === "") continue;
    const d = new Date(c);
    if (!Number.isNaN(d.getTime())) return d;
  }
  const start = resolveTaskStartDate(row, existing);
  const duration =
    parsePositiveDuration(row?.Duration) ??
    parsePositiveDuration(row?.ganttProperties?.duration) ??
    parsePositiveDuration(existing?.Duration);
  if (start != null && duration != null) {
    const e = new Date(start);
    e.setDate(e.getDate() + duration);
    return e;
  }
  return undefined;
}

/** Proje görev listesi: kayıt için Guid id. Modules (ad) yalnızca geriye dönük fallback. */
function resolveToModuleIds(values: string[], moduleList: GanttModuleOption[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of values) {
    const t = String(raw ?? "").trim();
    if (!t) continue;
    let id = "";
    if (MODULE_GUID_RE.test(t)) {
      id = canonicalModuleId(t);
    } else {
      const lower = t.toLowerCase();
      const byName = moduleList.find((m) => String(m.name).trim().toLowerCase() === lower);
      if (byName) id = canonicalModuleId(byName.id);
    }
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

function extractModuleIdsFromApiTask(task: any, moduleList: GanttModuleOption[] = []): string[] {
  const rawIds = task?.moduleIds ?? task?.ModuleIds;
  if (Array.isArray(rawIds) && rawIds.length > 0) {
    return resolveToModuleIds(rawIds.map(String), moduleList);
  }
  if (typeof rawIds === "string" && rawIds.trim()) {
    return resolveToModuleIds([rawIds], moduleList);
  }

  // Eski cevap: yalnızca Modules (ad) — mümkünse id'ye çevir
  const rawNames = task?.modules ?? task?.Modules;
  if (Array.isArray(rawNames) && rawNames.length > 0) {
    return resolveToModuleIds(rawNames.map(String), moduleList);
  }
  if (typeof rawNames === "string" && rawNames.trim()) {
    return resolveToModuleIds([rawNames], moduleList);
  }
  return [];
}

function extractProjectStatusFromApiTask(task: any): ProjectTypes | null {
  const raw = task?.projectStatus ?? task?.ProjectStatus;
  if (raw == null || raw === "") return null;
  return Number(raw) as ProjectTypes;
}

function normalizeProjectStatusFromRow(row: any): ProjectTypes | null {
  const raw =
    row?.projectStatus ??
    row?.ProjectStatus ??
    row?.taskData?.projectStatus ??
    row?.taskData?.ProjectStatus;
  if (raw == null || raw === "") return null;
  return Number(raw) as ProjectTypes;
}

const MODULE_GUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Görev satırı ile GetActiveModules kayıtlarını aynı anahtarla eşlemek (GUID büyük/küçük harf farkı dahil). */
function canonicalModuleId(raw: string): string {
  const t = String(raw).trim();
  if (!t) return t;
  return MODULE_GUID_RE.test(t) ? t.toLowerCase() : t;
}

type GanttModuleOption = { id: string; name: string };

function normalizeActiveModulesFromApi(rawList: unknown): GanttModuleOption[] {
  if (!Array.isArray(rawList)) return [];
  const out: GanttModuleOption[] = [];
  for (const m of rawList) {
    if (!m || typeof m !== "object") continue;
    const anyM = m as Record<string, unknown>;
    const rawId = anyM.id ?? anyM.Id;
    if (rawId == null || String(rawId).trim() === "") continue;
    const id = canonicalModuleId(String(rawId));
    const nm = anyM.name ?? anyM.Name;
    const name = nm != null && String(nm).trim() !== "" ? String(nm).trim() : id;
    out.push({ id, name });
  }
  return out;
}

function resolveModuleDisplayName(moduleList: GanttModuleOption[], raw: string): string {
  const trimmed = String(raw).trim();
  if (!trimmed) return trimmed;
  const key = canonicalModuleId(trimmed);
  const byId = moduleList.find((m) => canonicalModuleId(m.id) === key);
  if (byId) return byId.name;
  const lower = trimmed.toLowerCase();
  const byName = moduleList.find((m) => String(m.name).trim().toLowerCase() === lower);
  if (byName) return byName.name;
  return trimmed;
}

/** Syncfusion hücre stillerini ezmeyen sabit chip sınıfları (styles.css) */
const STATUS_CHIP_CLASS: Record<string, string> = {
  Analiz: "gantt-chip gantt-chip--backlog",
  Realization: "gantt-chip gantt-chip--realization",
  UAT: "gantt-chip gantt-chip--uat",
  Cutover: "gantt-chip gantt-chip--preparation",
  DONE: "gantt-chip gantt-chip--done",
  Beklemede: "gantt-chip gantt-chip--pending",
  "—": "gantt-chip gantt-chip--empty",
};

function getStatusChipClass(label: string): string {
  return STATUS_CHIP_CLASS[label] ?? "gantt-chip gantt-chip--empty";
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Durum kolonu React template ile büyük listelerde rebind sonrası boş kalıyor; native HTML kullan. */
function renderProjectStatusCellHtml(row: any): string {
  const status = normalizeProjectStatusFromRow(row);
  if (status == null) return '<span class="gantt-chip-empty">-</span>';
  const label = getProjectStatusLabel(status);
  return `<span class="${getStatusChipClass(label)}" title="${escapeHtml(label)}">${escapeHtml(label)}</span>`;
}

function paintGanttSubProjectRow(gantt: any, taskId: unknown, rowData: any) {
  if (!gantt || taskId == null) return;
  try {
    const rowEl: HTMLElement | null = gantt.getRowByID?.(taskId) ?? null;
    if (!rowEl) return;
    rowEl.classList.toggle("gantt-row--subproject", normalizeIsSubProjectFromRow(rowData));
  } catch {
    /* satır henüz yok */
  }
}

const SUBPROJECT_TASKBAR_COLORS: Record<string, { bg: string; progress: string; border: string }> = {
  default: { bg: "#2dd4bf", progress: "#0f766e", border: "#0d9488" },
  Analiz: { bg: "#94a3b8", progress: "#475569", border: "#64748b" },
  Realization: { bg: "#60a5fa", progress: "#1d4ed8", border: "#2563eb" },
  UAT: { bg: "#a78bfa", progress: "#6d28d9", border: "#7c3aed" },
  Cutover: { bg: "#fbbf24", progress: "#b45309", border: "#d97706" },
  DONE: { bg: "#34d399", progress: "#047857", border: "#059669" },
  Beklemede: { bg: "#fb923c", progress: "#c2410c", border: "#ea580c" },
};

function getSubProjectTaskbarColors(row: any): { bg: string; progress: string; border: string } {
  const status = normalizeProjectStatusFromRow(row);
  if (status == null) return SUBPROJECT_TASKBAR_COLORS.default;
  const label = getProjectStatusLabel(status);
  return SUBPROJECT_TASKBAR_COLORS[label] ?? SUBPROJECT_TASKBAR_COLORS.default;
}

function toGanttDate(value: unknown): Date | undefined {
  if (value == null || value === "") return undefined;
  const d = value instanceof Date ? value : new Date(value as string | number);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

/** updateRecordByID beforeSave döngüsüne girer; kayıt sonrası satırı yerinde boyar. */
function paintGanttProjectStatusCell(gantt: any, taskId: unknown, rowData: any) {
  if (!gantt || taskId == null) return;
  try {
    const rowEl: HTMLElement | null = gantt.getRowByID?.(taskId) ?? null;
    if (!rowEl) return;
    const cols: any[] =
      gantt.treeGrid?.grid?.getColumns?.() ?? gantt.treeGrid?.columns ?? [];
    const colIndex = cols.findIndex((c: any) => c.field === "projectStatus");
    if (colIndex < 0) return;
    const cell = rowEl.querySelectorAll("td.e-rowcell")[colIndex] as HTMLElement | undefined;
    if (cell) cell.innerHTML = renderProjectStatusCellHtml(rowData);
  } catch {
    /* hücre henüz yok */
  }
}

function applyLocalPatchToGanttRecord(gantt: any, nextRow: any, patch: Record<string, unknown>) {
  const rec = gantt?.getRecordByID?.(String(nextRow.TaskID));
  if (!rec) return null;

  Object.assign(rec, patch);
  if (rec.taskData) Object.assign(rec.taskData, patch);
  applyProjectStatusToRow(rec, nextRow.projectStatus ?? null);
  if (typeof nextRow.isSubProject === "boolean") {
    applyIsSubProjectToRow(rec, nextRow.isSubProject);
  }
  if (Array.isArray(nextRow.moduleIds)) {
    applyModuleIdsToRow(rec, nextRow.moduleIds);
  }
  if (Array.isArray(patch.resources)) {
    applyResourcesToRow(rec, patch.resources as GanttResourcePoolItem[]);
  }

  const gp = rec.ganttProperties;
  if (gp) {
    if (patch.TaskName != null) gp.taskName = patch.TaskName;
    if (patch.Progress != null) gp.progress = patch.Progress;
    if (patch.Duration != null) gp.duration = patch.Duration;
    if (patch.Notes != null) gp.notes = patch.Notes;
    const start = toGanttDate(patch.StartDate);
    const end = toGanttDate(patch.EndDate);
    if (start) gp.startDate = start;
    if (end) gp.endDate = end;
  }

  try {
    gantt.setRecordValue?.("projectStatus", nextRow.projectStatus ?? null, rec, true);
  } catch {
    /* setRecordValue bazı kayıtlarda yok */
  }
  return rec;
}

function getModuleChipClass(key: string): string {
  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  return `gantt-chip gantt-chip--module gantt-chip--mod-${hash % 10}`;
}

/** Kök görev mi (Syncfusion / API: null, 0, boş). */
function isRootParentId(pid: unknown): boolean {
  if (pid === null || pid === undefined || pid === "") return true;
  const n = Number(pid);
  return n === 0 || Number.isNaN(n);
}

function parsePositiveDuration(value: unknown): number | undefined {
  if (value == null || value === "") return undefined;
  if (typeof value === "object" && value !== null && "value" in (value as object)) {
    return parsePositiveDuration((value as { value?: unknown }).value);
  }
  if (typeof value === "number" && Number.isFinite(value) && value > 0) {
    return Math.max(1, Math.round(value));
  }
  if (typeof value === "string") {
    const parsed = parseFloat(value.replace(",", "."));
    if (Number.isFinite(parsed) && parsed > 0) return Math.max(1, Math.round(parsed));
  }
  return undefined;
}

function pickGuidString(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return MODULE_GUID_RE.test(trimmed) ? trimmed : undefined;
}

/** Syncfusion kaydı TaskID kullanır; DB Guid'i özel `Id` alanında kalır ve diyalogda yoktur. */
function resolveGanttTaskGuid(row: any, projectRows: any[]): string | undefined {
  if (!row || typeof row !== "object") return undefined;
  const nested = row.taskData && typeof row.taskData === "object" ? row.taskData : null;
  const fromRow =
    pickGuidString(row.Id) ??
    pickGuidString(row.id) ??
    pickGuidString(nested?.Id) ??
    pickGuidString(nested?.id);
  if (fromRow) return fromRow;

  const taskId = row.TaskID ?? row.taskId ?? nested?.TaskID ?? nested?.taskId;
  if (taskId == null || taskId === "") return undefined;
  const existing = projectRows.find((t) => Number(t.TaskID) === Number(taskId));
  return pickGuidString(existing?.Id) ?? pickGuidString(existing?.id);
}

type GanttResourcePoolItem = {
  id?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  userName?: string | null;
  fullName?: string | null;
};

/** Gantt resources bazen nesne, bazen id dizisi, bazen virgüllü string verir. API TaskUsersDto[] bekler. */
function normalizeGanttTaskUsers(
  resourcesValue: unknown,
  resourcePool: GanttResourcePoolItem[] = [],
): ProjectTasksUpdateDto["users"] {
  if (resourcesValue == null) return undefined;

  let items: unknown[] = [];
  if (typeof resourcesValue === "string") {
    items = resourcesValue
      .split(/[;,]/)
      .map((s) => s.trim())
      .filter(Boolean);
  } else if (Array.isArray(resourcesValue)) {
    items = resourcesValue;
  } else {
    return undefined;
  }

  const result: NonNullable<ProjectTasksUpdateDto["users"]> = [];
  const seen = new Set<string>();

  const resolvePoolId = (raw: string): string | undefined => {
    const guid = pickGuidString(raw);
    if (guid) return guid;
    const lower = raw.trim().toLowerCase();
    if (!lower) return undefined;
    const match = resourcePool.find((r) => {
      const full = `${r.firstName ?? ""} ${r.lastName ?? ""}`.trim().toLowerCase();
      return (
        String(r.id ?? "").toLowerCase() === lower ||
        String(r.fullName ?? "").trim().toLowerCase() === lower ||
        full === lower ||
        String(r.userName ?? "").toLowerCase() === lower
      );
    });
    return pickGuidString(match?.id ?? undefined);
  };

  for (const item of items) {
    let rawId = "";
    if (typeof item === "string" || typeof item === "number") {
      rawId = String(item).trim();
    } else if (item && typeof item === "object") {
      const o = item as Record<string, unknown>;
      rawId = String(o.id ?? o.Id ?? o.resourceId ?? o.userId ?? o.UserId ?? "").trim();
      if (!rawId || rawId === "undefined" || rawId === "null") {
        rawId = String(o.fullName ?? o.resourceName ?? o.userName ?? "").trim();
      }
    }
    const id = resolvePoolId(rawId);
    if (!id || seen.has(id.toLowerCase())) continue;
    seen.add(id.toLowerCase());
    result.push({ id });
  }

  return result.length > 0 ? result : undefined;
}

/**
 * Veri yenilendikten sonra ağacı kapatıp sadece bu TaskID satırının görünmesi için
 * kökten üst üste expand edilmesi gereken TaskID listesi (kök → ... → doğrudan üst).
 * Örn. 4 güncellenince [1]; 9 güncellenince [7]; 6 altında 4 altında 1 ise [1, 4].
 */
function getAncestorTaskIdsToExpandForTask(taskId: number, taskList: any[]): number[] {
  const byTaskId = new Map<number, any>();
  for (const t of taskList) {
    const tid = Number(t.TaskID);
    if (!Number.isNaN(tid)) byTaskId.set(tid, t);
  }
  const path: number[] = [];
  let cur = byTaskId.get(taskId);
  if (!cur) return path;
  while (cur) {
    const pid = cur.ParentID;
    if (isRootParentId(pid)) break;
    const p = byTaskId.get(Number(pid));
    if (!p) break;
    path.unshift(Number(p.TaskID));
    cur = p;
  }
  return path;
}

/**
 * Gantt'ın o anki expand durumunu (açık olan parent TaskID'leri) flatData'dan okur.
 * Programatik rebind'lerden önce yakalanır; dataBound'da collapseAll + expandByID
 * ile geri yüklenerek kullanıcının açtığı dalların kapanması engellenir.
 */
function captureExpandedTaskIds(gantt: GanttComponent | null): Set<number> {
  const set = new Set<number>();
  const flat = (gantt as any)?.flatData;
  if (!Array.isArray(flat)) return set;
  for (const rec of flat) {
    if (!rec?.hasChildRecords || !rec?.expanded) continue;
    const tid = Number(rec?.ganttProperties?.taskId ?? rec?.TaskID);
    if (!Number.isNaN(tid)) set.add(tid);
  }
  return set;
}

function getChartScrollObject(gantt: GanttComponent | null): any | undefined {
  return (gantt as any)?.ganttChartModule?.scrollObject;
}

/** Grafik tarafının o anki yatay kaydırma konumu (px). */
function captureChartScrollLeft(gantt: GanttComponent | null): number | null {
  const scrollObj = getChartScrollObject(gantt);
  const el: HTMLElement | undefined = scrollObj?.element;
  if (!el) return null;
  const left = el.scrollLeft ?? scrollObj?.previousScroll?.left;
  return typeof left === "number" && Number.isFinite(left) ? left : null;
}

function restoreChartScrollLeft(gantt: GanttComponent | null, left: number | null) {
  if (left == null || left <= 0) return;
  const scrollObj = getChartScrollObject(gantt);
  if (!scrollObj) return;
  try {
    scrollObj.setScrollLeft(left);
  } catch {
    /* scroll modülü hazır değilse */
  }
}

/**
 * Satırın taskbar'ı görünür zaman penceresinin dışındaysa grafiği o göreve kaydırır.
 * Görev tarihleri ekrandaki aralığın dışında kaldığında satır "boş" görünüyor ve
 * kullanıcı grid ile grafik verisinin farklı olduğunu sanıyordu.
 * Not: Syncfusion 'expanded' event'i TreeGrid argümanlarını iletir; data tek kayıt
 * ya da kayıt dizisi olabilir, ganttProperties bulunmayabilir — hepsi ele alınır.
 */
function scrollChartToTaskIfHidden(gantt: GanttComponent | null, rowOrRows: any) {
  if (!gantt || rowOrRows == null) return;
  const row = Array.isArray(rowOrRows) ? rowOrRows[0] : rowOrRows;
  if (row == null) return;
  const taskId =
    row?.ganttProperties?.taskId ?? row?.TaskID ?? row?.taskData?.TaskID;
  if (taskId == null) return;

  let gp = row.ganttProperties;
  if (!gp) {
    try {
      gp = (gantt as any).getRecordByID?.(String(taskId))?.ganttProperties;
    } catch {
      /* kayıt bulunamazsa scrollToTask kendisi no-op yapar */
    }
  }

  const el: HTMLElement | undefined = getChartScrollObject(gantt)?.element;
  const left = Number(gp?.left);
  if (el && Number.isFinite(left)) {
    const viewStart = el.scrollLeft;
    const viewEnd = viewStart + el.clientWidth;
    const width = Number(gp?.width);
    const barEnd = left + (Number.isFinite(width) ? width : 0);
    if (barEnd > viewStart && left < viewEnd) return; // bar zaten görünür
  }

  try {
    (gantt as any).scrollToTask(String(taskId));
  } catch {
    /* kayıt henüz render edilmediyse */
  }
}

function clearSyncfusionGanttSpinner(gantt: GanttComponent | null) {
  const g = gantt as any;
  if (!g) return;
  try {
    g.hideLoadingIndicator?.();
  } catch {

  }
  try {
    g.hideSpinner?.();
  } catch {

  }
}

function removeOrphanSyncfusionDialogOverlays(doc: Document) {
  try {
    if (doc.querySelector(".e-dialog.e-popup-open")) return;
    doc.querySelectorAll(".e-dlg-overlay").forEach((n) => (n as HTMLElement).remove());
  } catch {

  }
}

function resetStuckEj2DialogBodyState(doc: Document) {
  try {
    doc.body?.classList.remove("e-dlg-target", "e-scroll-disabled");
    doc.documentElement?.classList.remove("e-dlg-target", "e-scroll-disabled");
  } catch {

  }
}

function tearDownSyncfusionBlockingUi(gantt: GanttComponent | null, doc?: Document) {
  const d = doc ?? (typeof document !== "undefined" ? document : null);
  if (!d) return;
  clearSyncfusionGanttSpinner(gantt);
  removeOrphanSyncfusionDialogOverlays(d);
  resetStuckEj2DialogBodyState(d);
}

function releaseGanttAfterAsyncToolbarAction(gantt: GanttComponent | null) {
  if (!gantt) return;
  const inst = gantt as any;

  try {
    inst.closeGanttActions?.();
    inst.editModule?.dialogObj?.hide?.();
  } catch {

  }

  const root = inst.element as HTMLElement | undefined;
  if (root) {
    root.style.removeProperty("pointer-events");
    root.querySelectorAll(".e-footer-content button.e-btn").forEach((btn) => {
      (btn as HTMLElement).style.removeProperty("pointer-events");
    });
  }

  document.querySelectorAll('.e-spinner-pane, .e-dialog-overlay').forEach((el) => {
    if (el && (el as HTMLElement).style.display !== 'none') {
      (el as HTMLElement).style.display = 'none';
    }
  });

  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      clearSyncfusionGanttSpinner(inst);
    });
  });
}

function hasExplicitModuleEditPayload(taskData: any): boolean {
  if (!taskData || typeof taskData !== "object") return false;
  if ("moduleIds" in taskData || "modules" in taskData) return true;
  const inner = taskData.taskData;
  return !!(inner && typeof inner === "object" && ("moduleIds" in inner || "modules" in inner));
}

function getAssigneeDisplayNames(resources: unknown): string[] {
  if (resources == null) return [];
  if (typeof resources === "string") {
    return resources
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }
  if (Array.isArray(resources)) {
    return resources
      .map((r: any) => {
        if (typeof r === "string") return r.trim();
        const name = [r?.firstName, r?.lastName].filter(Boolean).join(" ").trim();
        return (r?.fullName || name || r?.userName || (r?.id != null ? String(r.id) : "")).trim();
      })
      .filter(Boolean);
  }
  return [];
}

function pickEditedTaskName(taskData: any, existing: any): string {
  const from =
    taskData?.TaskName ??
    taskData?.name ??
    taskData?.taskData?.TaskName ??
    taskData?.taskData?.name;
  if (from != null && String(from).trim().length > 0) return String(from).trim();
  return String(existing?.TaskName ?? "");
}

/**
 * PUT sonrası tam liste çekmeden state güncellemesi (yapısal değişiklik yoksa).
 */
function buildLocalRowPatchFromTaskData(
  taskData: any,
  calculatedDuration: number,
  existing: any
): Record<string, unknown> {
  const modulesArray = hasExplicitModuleEditPayload(taskData)
    ? resolveToModuleIds(normalizeModuleIdsFromRow(taskData), [])
    : normalizeModuleIdsFromRow(existing);

  const taskName = pickEditedTaskName(taskData, existing);

  const nextResources =
    taskData.resources !== undefined && taskData.resources !== null
      ? taskData.resources
      : existing.resources;

  return {
    Id: taskData.Id ?? existing.Id,
    TaskID: taskData.TaskID ?? existing.TaskID,
    TaskName: taskName,
    StartDate: taskData.StartDate ?? existing.StartDate,
    EndDate: taskData.EndDate ?? existing.EndDate,
    Duration: calculatedDuration,
    Progress: taskData.Progress ?? existing.Progress,
    Predecessor: taskData.Predecessor ?? existing.Predecessor,
    ParentID: taskData.ParentID ?? existing.ParentID,
    Notes: taskData.Notes ?? existing.Notes,
    IsManual: taskData.IsManual ?? existing.IsManual,
    Milestone: taskData.Milestone ?? existing.Milestone ?? false,
    resources: nextResources,
    modules: modulesArray.slice(),
    moduleIds: modulesArray.slice(),
    projectStatus:
      normalizeProjectStatusFromRow(taskData) ?? existing?.projectStatus ?? null,
    ...resolveChecklistForSave(taskData, existing),
    liveDate: resolveLiveDateForSave(taskData, existing),
    isSubProject: hasIsSubProjectField(taskData)
      ? normalizeIsSubProjectFromRow(taskData)
      : Boolean(existing?.isSubProject),
  };
}

/** Gantt satırında moduleIds kökte veya taskData altında olabilir; yeni görevde Syncfusion boş string yazar. */
function normalizeModuleIdsFromRow(row: any): string[] {
  const raw =
    row?.moduleIds ??
    row?.taskData?.moduleIds ??
    row?.modules ??
    row?.Modules ??
    row?.taskData?.modules ??
    row?.taskData?.ModuleIds ??
    row?.taskData?.Modules;
  if (Array.isArray(raw)) {
    return raw.map(String).filter(Boolean).map(canonicalModuleId);
  }
  if (typeof raw === "string") {
    const t = raw.trim();
    return t ? [canonicalModuleId(t)] : [];
  }
  return [];
}

function readModuleIdsFromDialogElement(
  root: HTMLElement | null | undefined,
): string[] | undefined {
  if (!root) return undefined;
  const moduleHost =
    root.querySelector<HTMLElement>(".gantt-module-status-row__modules") ?? root;
  const inst = (moduleHost as any)?.ej2_instances?.[0];
  if (!inst || inst.value === undefined) return undefined;
  const v = inst.value;
  if (Array.isArray(v)) {
    return v.map(String).filter(Boolean).map(canonicalModuleId);
  }
  return v ? [canonicalModuleId(String(v))] : [];
}

/** Modüller sekmesi Syncfusion save data'ya her zaman yansımaz; kayıt öncesi DOM'dan okunur. */
function mergeDialogModuleIdsIntoSaveData(data: any, moduleList: GanttModuleOption[]) {
  const editor = document.querySelector<HTMLElement>(
    ".e-dialog.e-popup-open .gantt-module-status-editor",
  );
  const fromDom = readModuleIdsFromDialogElement(editor);
  const raw = fromDom !== undefined ? fromDom : normalizeModuleIdsFromRow(data);
  applyModuleIdsToRow(data, resolveToModuleIds(raw, moduleList));
}

/** Durum alanı artık alt proje ayrımı olmadan tüm görevlerde düzenlenebilir. */
function shouldShowModuleStatusField(_rowData: any): boolean {
  return true;
}

function destroyEj2WidgetsIn(host: HTMLElement) {
  const seen = new Set<unknown>();
  const tryDestroy = (inst: { destroy?: () => void } | undefined) => {
    if (!inst || seen.has(inst)) return;
    seen.add(inst);
    try {
      inst.destroy?.();
    } catch {
      /* ignore */
    }
  };
  tryDestroy((host as any).ej2_instances?.[0]);
  host.querySelectorAll("*").forEach((el) => {
    tryDestroy((el as any).ej2_instances?.[0]);
  });
}

function refreshGanttDialogModuleStatusEditors(
  rowData: any,
  moduleList: GanttModuleOption[],
) {
  const ids = resolveToModuleIds(normalizeModuleIdsFromRow(rowData), moduleList);
  applyModuleIdsToRow(rowData, ids);
  const status = normalizeProjectStatusFromRow(rowData);
  const wantStatus = shouldShowModuleStatusField(rowData);

  document
    .querySelectorAll<HTMLElement>(".e-dialog.e-popup-open .gantt-module-status-editor")
    .forEach((host) => {
      const hasStatusHost = Boolean(
        host.querySelector<HTMLElement>(".gantt-module-status-row__status"),
      );
      if (wantStatus !== hasStatusHost) {
        renderModuleStatusEditor(host, rowData, moduleList);
        return;
      }

      const moduleHost =
        host.querySelector<HTMLElement>(".gantt-module-status-row__modules") ?? host;
      const statusHost = host.querySelector<HTMLElement>(".gantt-module-status-row__status");
      const moduleInst = getEj2InstanceFromHost(moduleHost);

      // Editor zaten varsa yeniden yaratma — Syncfusion boş string yazmış olabilir;
      // mevcut MultiSelect / DropDown değerini satır verisiyle güncelle.
      if (moduleInst) {
        try {
          moduleInst.dataSource = moduleList;
          moduleInst.value = ids;
          moduleInst.dataBind?.();
        } catch {
          renderModuleStatusEditor(host, rowData, moduleList);
          return;
        }
        if (statusHost) {
          const select = statusHost.querySelector<HTMLSelectElement>(
            "select.gantt-module-status-select",
          );
          if (select) {
            select.value = status == null ? STATUS_UNSET : String(status);
          } else {
            const statusInst = getEj2InstanceFromHost(statusHost);
            if (statusInst) {
              try {
                statusInst.value = status == null ? STATUS_UNSET : String(status);
                statusInst.dataBind?.();
              } catch {
                /* durum güncellenemedi — modüller yine de set edildi */
              }
            }
          }
        }
        syncTaskChecklistSelects(host, rowData);
        return;
      }

      renderModuleStatusEditor(host, rowData, moduleList);
    });
}

function renderModuleStatusEditor(
  host: HTMLElement,
  rowData: any,
  moduleList: GanttModuleOption[],
) {
  destroyEj2WidgetsIn(host);
  host.innerHTML = "";
  host.className = "gantt-module-status-editor";
  host.style.width = "100%";
  host.closest(".e-edit-form-column")?.classList.add("gantt-modules-tab-column");

  if (!shouldShowModuleStatusField(rowData)) {
    appendModuleMultiSelect(host, rowData, moduleList);
    appendTaskChecklist(host, rowData);
    return;
  }

  const row = document.createElement("div");
  row.className = "gantt-module-status-row";
  const moduleHost = document.createElement("div");
  moduleHost.className = "gantt-module-status-row__modules";
  const statusHost = document.createElement("div");
  statusHost.className = "gantt-module-status-row__status";
  row.append(moduleHost, statusHost);
  host.appendChild(row);
  appendModuleMultiSelect(moduleHost, rowData, moduleList);
  appendStatusDropDown(statusHost, rowData);
  appendTaskChecklist(host, rowData);
}

function applyModuleIdsToRow(rowData: any, next: string[]) {
  rowData.moduleIds = next;
  rowData.modules = next;
  if (rowData.taskData) {
    rowData.taskData.moduleIds = next;
    rowData.taskData.modules = next;
  }
}

function applyProjectStatusToRow(rowData: any, next: ProjectTypes | null) {
  rowData.projectStatus = next;
  if (rowData.taskData) {
    rowData.taskData.projectStatus = next;
  }
}

type ProjectTaskChecklistKey =
  | "systemAccess"
  | "conceptualApproval"
  | "uatTestScenarios"
  | "masterDataTemplate"
  | "authorization"
  | "integration"
  | "isSchemaMigrated"
  | "isMasterDataMigratedFromLegacySystem";

type ProjectTaskChecklist = Record<ProjectTaskChecklistKey, number | null>;

const PROJECT_TASK_CHECKLIST_FIELDS: { key: ProjectTaskChecklistKey; label: string }[] = [
  { key: "systemAccess", label: "Sisteme giriş sağlandı mı?" },
  { key: "conceptualApproval", label: "Kavramsal onay alındı mı?" },
  { key: "uatTestScenarios", label: "UAT test senaryoları müşteriye atıldı mı?" },
  { key: "masterDataTemplate", label: "Ana veri format müşteriye atıldı mı?" },
  { key: "authorization", label: "Yetkilendirme" },
  { key: "integration", label: "Entegrasyon çalışmaları" },
  { key: "isSchemaMigrated", label: "Şema taşındı mı?" },
  { key: "isMasterDataMigratedFromLegacySystem", label: "Ana veri eski sistemden mi taşındı?" },
];

const PROJECT_TASK_STATUS_OPTIONS: { label: string; value: string }[] = [
  { label: "Seçilmedi", value: "__unset__" },
  { label: "Başlanmadı", value: "1" },
  { label: "Danışmanda Devam Ediyor", value: "2" },
  { label: "Müşteride Devam Ediyor", value: "3" },
  { label: "Tamamlandı", value: "4" },
];

function parseProjectTaskStatus(raw: unknown): number | null {
  if (raw == null || raw === "" || raw === "__unset__") return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 1 || n > 4) return null;
  return n;
}

function readChecklistValue(row: any, key: ProjectTaskChecklistKey): number | null {
  if (!row || typeof row !== "object") return null;
  const pascal = key.charAt(0).toUpperCase() + key.slice(1);
  const raw = row[key] ?? row[pascal] ?? row?.taskData?.[key] ?? row?.taskData?.[pascal];
  return parseProjectTaskStatus(raw);
}

function hasChecklistKey(row: any, key: ProjectTaskChecklistKey): boolean {
  if (!row || typeof row !== "object") return false;
  const pascal = key.charAt(0).toUpperCase() + key.slice(1);
  return key in row || pascal in row || (row.taskData && (key in row.taskData || pascal in row.taskData));
}

function extractChecklistFromApiTask(task: any): ProjectTaskChecklist {
  const next = {} as ProjectTaskChecklist;
  for (const field of PROJECT_TASK_CHECKLIST_FIELDS) {
    next[field.key] = readChecklistValue(task, field.key);
  }
  return next;
}

function applyTaskChecklistToRow(rowData: any, next: Partial<ProjectTaskChecklist>) {
  if (!rowData) return;
  for (const field of PROJECT_TASK_CHECKLIST_FIELDS) {
    if (!(field.key in next)) continue;
    const value = next[field.key] ?? null;
    rowData[field.key] = value;
    if (rowData.taskData) rowData.taskData[field.key] = value;
  }
}

function hydrateMissingChecklist(rowData: any, source: any) {
  if (!rowData || !source) return;
  const next: Partial<ProjectTaskChecklist> = {};
  for (const field of PROJECT_TASK_CHECKLIST_FIELDS) {
    if (hasChecklistKey(rowData, field.key)) continue;
    next[field.key] = readChecklistValue(source, field.key);
  }
  applyTaskChecklistToRow(rowData, next);
}

function resolveChecklistForSave(taskData: any, existing: any): ProjectTaskChecklist {
  const next = {} as ProjectTaskChecklist;
  for (const field of PROJECT_TASK_CHECKLIST_FIELDS) {
    if (hasChecklistKey(taskData, field.key)) {
      next[field.key] = readChecklistValue(taskData, field.key);
    } else {
      next[field.key] = readChecklistValue(existing, field.key);
    }
  }
  return next;
}

/** HTML date input (yyyy-MM-dd); boşsa null. */
function formatLiveDateForInput(value: unknown): string {
  if (value == null || value === "") return "";
  if (typeof value === "string") {
    const match = value.match(/^(\d{4}-\d{2}-\d{2})/);
    if (match) return match[1];
  }
  const date = value instanceof Date ? value : new Date(String(value));
  if (Number.isNaN(date.getTime())) return "";
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function parseLiveDateInput(raw: string | null | undefined): string | null {
  if (raw == null || raw.trim() === "") return null;
  const match = raw.trim().match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : null;
}

function readLiveDateFromRow(row: any): string | null {
  if (!row || typeof row !== "object") return null;
  const raw =
    row.liveDate ??
    row.LiveDate ??
    row?.taskData?.liveDate ??
    row?.taskData?.LiveDate;
  const formatted = formatLiveDateForInput(raw);
  return formatted || null;
}

function hasLiveDateKey(row: any): boolean {
  if (!row || typeof row !== "object") return false;
  return (
    "liveDate" in row ||
    "LiveDate" in row ||
    (row.taskData && ("liveDate" in row.taskData || "LiveDate" in row.taskData))
  );
}

function applyLiveDateToRow(rowData: any, next: string | null) {
  if (!rowData) return;
  rowData.liveDate = next;
  if (rowData.taskData) rowData.taskData.liveDate = next;
}

function hydrateMissingLiveDate(rowData: any, source: any) {
  if (!rowData || !source) return;
  if (hasLiveDateKey(rowData)) return;
  applyLiveDateToRow(rowData, readLiveDateFromRow(source));
}

function resolveLiveDateForSave(taskData: any, existing: any): string | null {
  if (hasLiveDateKey(taskData)) return readLiveDateFromRow(taskData);
  return readLiveDateFromRow(existing);
}

function readLiveDateFromElement(
  root: HTMLElement | null | undefined,
): string | null | undefined {
  if (!root) return undefined;
  const wrap = root.querySelector<HTMLElement>(".gantt-task-checklist");
  if (!wrap) return undefined;
  const input = wrap.querySelector<HTMLInputElement>("input[data-live-date]");
  if (!input) return undefined;
  return parseLiveDateInput(input.value);
}

/**
 * Durum değeri: Syncfusion DropDownList dialog içinde güvenilir değil;
 * native select kullan (popup/z-index/value tipi sorunları yok).
 */
const STATUS_UNSET = "__unset__" as const;

const GANTT_STATUS_NATIVE_OPTIONS: { label: string; value: string }[] = [
  { label: "Seçilmedi", value: STATUS_UNSET },
  ...projectTypeOptions.map((o) => ({ label: o.label, value: String(o.value) })),
];

function parseStatusSelectValue(raw: string | null | undefined): ProjectTypes | null {
  if (raw == null || raw === "" || raw === STATUS_UNSET) return null;
  const n = Number(raw);
  return Number.isFinite(n) ? (n as ProjectTypes) : null;
}

function getEj2InstanceFromHost(host: HTMLElement | null | undefined): any | undefined {
  if (!host) return undefined;
  const direct = (host as any).ej2_instances?.[0];
  if (direct) return direct;
  const child = host.querySelector(
    ".e-multiselect, .e-dropdownlist, .e-ddl",
  ) as HTMLElement | null;
  if (child && (child as any).ej2_instances?.[0]) {
    return (child as any).ej2_instances[0];
  }
  const nodes = host.querySelectorAll<HTMLElement>("*");
  for (let i = 0; i < nodes.length; i++) {
    const inst = (nodes[i] as any).ej2_instances?.[0];
    if (!inst) continue;
    const name = inst.getModuleName?.();
    if (name === "dropdownlist" || name === "multiselect") return inst;
  }
  return undefined;
}

function readProjectStatusFromCompositeElement(
  root: HTMLElement | null | undefined,
): ProjectTypes | null | undefined {
  if (!root) return undefined;
  const statusHost = root.classList.contains("gantt-module-status-row__status")
    ? root
    : root.querySelector<HTMLElement>(".gantt-module-status-row__status");
  if (!statusHost) return undefined;

  const select = statusHost.querySelector<HTMLSelectElement>("select.gantt-module-status-select");
  if (select) {
    return parseStatusSelectValue(select.value);
  }

  const inst = getEj2InstanceFromHost(statusHost);
  if (!inst) return undefined;
  return parseStatusSelectValue(
    inst.value == null ? STATUS_UNSET : String(inst.value),
  );
}

function readModuleIdsFromCompositeElement(
  root: HTMLElement | null | undefined,
): string[] | undefined {
  if (!root) return undefined;
  const moduleHost = root.classList.contains("gantt-module-status-row__modules")
    ? root
    : root.querySelector<HTMLElement>(".gantt-module-status-row__modules") ?? root;
  const inst = getEj2InstanceFromHost(moduleHost);
  if (!inst) return undefined;
  const v = inst.value;
  if (v == null || v === "") return [];
  if (Array.isArray(v)) {
    return v.map(String).filter(Boolean).map(canonicalModuleId);
  }
  return [canonicalModuleId(String(v))];
}

/** Modüller sekmesindeki birleşik editör dialog kaydına dahil değil; save öncesi DOM'dan okunur. */
function mergeDialogModuleStatusIntoSaveData(data: any) {
  const editor = document.querySelector<HTMLElement>(
    ".e-dialog.e-popup-open .gantt-module-status-editor",
  );
  if (!editor) return;

  const moduleIds = readModuleIdsFromCompositeElement(editor);
  if (moduleIds !== undefined) {
    applyModuleIdsToRow(data, moduleIds);
  }

  const status = readProjectStatusFromCompositeElement(editor);
  if (status !== undefined) {
    applyProjectStatusToRow(data, status);
  }

  const checklist = readTaskChecklistFromElement(editor);
  if (checklist) applyTaskChecklistToRow(data, checklist);

  const liveDate = readLiveDateFromElement(editor);
  if (liveDate !== undefined) applyLiveDateToRow(data, liveDate);
}

/** Durum (projectStatus) yalnızca Modüller sekmesi composite editöründe; kayıttan önce DOM'dan çek. */
function mergeDialogProjectStatusIntoSaveData(data: any) {
  const editor = document.querySelector<HTMLElement>(
    ".e-dialog.e-popup-open .gantt-module-status-editor",
  );
  if (!editor) return;
  const status = readProjectStatusFromCompositeElement(editor);
  if (status !== undefined) {
    applyProjectStatusToRow(data, status);
  }
  const checklist = readTaskChecklistFromElement(editor);
  if (checklist) applyTaskChecklistToRow(data, checklist);

  const liveDate = readLiveDateFromElement(editor);
  if (liveDate !== undefined) applyLiveDateToRow(data, liveDate);
}

function appendModuleMultiSelect(
  host: HTMLElement,
  rowData: any,
  moduleList: GanttModuleOption[],
) {
  // Grid'de ad görünebilir; MultiSelect value alanı Guid id ister
  const ids = resolveToModuleIds(normalizeModuleIdsFromRow(rowData), moduleList);
  applyModuleIdsToRow(rowData, ids);
  const ms = new MultiSelect({
    dataSource: moduleList,
    fields: { text: "name", value: "id" },
    mode: "Box",
    placeholder: "Modüller seçin",
    width: "100%",
    value: ids,
    change: (e: { value?: unknown }) => {
      const v = e.value;
      const next = resolveToModuleIds(
        Array.isArray(v)
          ? v.map(String).filter(Boolean)
          : v
            ? [String(v)]
            : [],
        moduleList,
      );
      applyModuleIdsToRow(rowData, next);
    },
  });
  ms.appendTo(host);
  // Constructor value bazen dataSource bağlanmadan uygulanmaz
  if (ids.length > 0) {
    try {
      ms.value = ids;
      ms.dataBind();
    } catch {
      /* ignore */
    }
  }
  return ms;
}

function appendStatusDropDown(host: HTMLElement, rowData: any) {
  // Önceki Syncfusion instance / çocukları temizle
  host.querySelectorAll(".e-dropdownlist, .e-ddl, select.gantt-module-status-select").forEach((el) => {
    const inst = (el as any).ej2_instances?.[0];
    try {
      inst?.destroy?.();
    } catch {
      /* ignore */
    }
  });
  host.innerHTML = "";

  const label = document.createElement("label");
  label.className = "gantt-module-status-row__status-label";
  label.htmlFor = `gantt-status-${Math.random().toString(36).slice(2, 9)}`;
  label.textContent = "Durum";
  host.appendChild(label);

  const select = document.createElement("select");
  select.id = label.htmlFor;
  select.className = "gantt-module-status-select";
  select.setAttribute("aria-label", "Durum");

  const current = normalizeProjectStatusFromRow(rowData);
  for (const opt of GANTT_STATUS_NATIVE_OPTIONS) {
    const option = document.createElement("option");
    option.value = opt.value;
    option.textContent = opt.label;
    select.appendChild(option);
  }
  select.value = current == null ? STATUS_UNSET : String(current);

  select.addEventListener("change", () => {
    applyProjectStatusToRow(rowData, parseStatusSelectValue(select.value));
  });

  host.appendChild(select);
  return select;
}

function appendLiveDateRow(wrap: HTMLElement, rowData: any) {
  const row = document.createElement("div");
  row.className = "gantt-task-checklist__row";

  const label = document.createElement("label");
  label.className = "gantt-task-checklist__label";
  const inputId = `gantt-livedate-${Math.random().toString(36).slice(2, 8)}`;
  label.htmlFor = inputId;
  label.textContent = "Canlı Tarih";

  const inputWrap = document.createElement("div");
  inputWrap.className = "gantt-task-checklist__select-wrap";
  const input = document.createElement("input");
  input.type = "date";
  input.id = inputId;
  input.className = "gantt-module-status-select gantt-live-date-input";
  input.dataset.liveDate = "true";
  input.setAttribute("aria-label", "Canlı Tarih");
  input.value = readLiveDateFromRow(rowData) ?? "";
  input.addEventListener("change", () => {
    applyLiveDateToRow(rowData, parseLiveDateInput(input.value));
  });

  inputWrap.appendChild(input);
  row.append(label, inputWrap);
  wrap.appendChild(row);
}

function appendTaskChecklist(host: HTMLElement, rowData: any) {
  host.querySelectorAll(".gantt-task-checklist").forEach((el) => el.remove());
  const wrap = document.createElement("div");
  wrap.className = "gantt-task-checklist";

  appendLiveDateRow(wrap, rowData);

  for (const field of PROJECT_TASK_CHECKLIST_FIELDS) {
    const row = document.createElement("div");
    row.className = "gantt-task-checklist__row";

    const label = document.createElement("label");
    label.className = "gantt-task-checklist__label";
    const selectId = `gantt-checklist-${field.key}-${Math.random().toString(36).slice(2, 8)}`;
    label.htmlFor = selectId;
    label.textContent = field.label;

    const selectWrap = document.createElement("div");
    selectWrap.className = "gantt-task-checklist__select-wrap";
    const select = document.createElement("select");
    select.id = selectId;
    select.className = "gantt-module-status-select";
    select.dataset.checklist = field.key;
    select.setAttribute("aria-label", field.label);

    const current = readChecklistValue(rowData, field.key);
    for (const opt of PROJECT_TASK_STATUS_OPTIONS) {
      const option = document.createElement("option");
      option.value = opt.value;
      option.textContent = opt.label;
      select.appendChild(option);
    }
    select.value = current == null ? "__unset__" : String(current);
    select.addEventListener("change", () => {
      applyTaskChecklistToRow(rowData, {
        [field.key]: parseProjectTaskStatus(select.value),
      });
    });

    selectWrap.appendChild(select);
    row.append(label, selectWrap);
    wrap.appendChild(row);
  }

  host.appendChild(wrap);
}

function syncTaskChecklistSelects(host: HTMLElement, rowData: any) {
  const wrap = host.querySelector<HTMLElement>(".gantt-task-checklist");
  if (!wrap) {
    appendTaskChecklist(host, rowData);
    return;
  }
  const liveDateInput = wrap.querySelector<HTMLInputElement>("input[data-live-date]");
  if (liveDateInput) {
    liveDateInput.value = readLiveDateFromRow(rowData) ?? "";
  }
  for (const field of PROJECT_TASK_CHECKLIST_FIELDS) {
    const select = wrap.querySelector<HTMLSelectElement>(
      `select[data-checklist="${field.key}"]`,
    );
    if (!select) continue;
    const current = readChecklistValue(rowData, field.key);
    select.value = current == null ? "__unset__" : String(current);
  }
}

function readTaskChecklistFromElement(root: HTMLElement | null | undefined): ProjectTaskChecklist | undefined {
  if (!root) return undefined;
  const wrap = root.querySelector<HTMLElement>(".gantt-task-checklist");
  if (!wrap) return undefined;
  const next = {} as ProjectTaskChecklist;
  for (const field of PROJECT_TASK_CHECKLIST_FIELDS) {
    const select = wrap.querySelector<HTMLSelectElement>(
      `select[data-checklist="${field.key}"]`,
    );
    next[field.key] = select ? parseProjectTaskStatus(select.value) : readChecklistValue(root as any, field.key);
  }
  return next;
}

const RESOURCES_ADDITIONAL_PARAMS = {
  columns: [
    { field: "checkbox", headerText: "", width: 30, textAlign: "Center" },
    { field: "fullName", headerText: "Kullanıcı", width: 450 },
    { field: "id", headerText: "ID", width: 1, maxWidth: 1 },
    { field: "unit", headerText: "Birim", width: 1, maxWidth: 1 },
  ],
  allowFiltering: false,
} as any;

type GanttSubProjectListItem = {
  id: string;
  name: string;
  usersLabel: string;
  modulesLabel: string;
  userIds: string[];
  moduleIds: string[];
};

type GanttSubProjectEditorContext = {
  resourcePool: GanttResourcePoolItem[];
  moduleList: GanttModuleOption[];
};

const GANTT_SUBPROJECT_RADIO_NAME = "gantt-subproject-id";

const mapTicketSubProjectsForGantt = (
  items: TicketSubProjectDto[],
): GanttSubProjectListItem[] =>
  items.map((item) => {
    const usersLabel =
      (item.users ?? [])
        .map((user) => `${user.firstName ?? ""} ${user.lastName ?? ""}`.trim())
        .filter(Boolean)
        .join(", ") || "-";
    const modulesLabel =
      (item.modules ?? [])
        .map((mod) => mod.name)
        .filter(Boolean)
        .join(", ") || "-";
    const userIds =
      (item.userIds?.length
        ? item.userIds
        : (item.users ?? []).map((user) => readUserIdFromObject(user))).filter(Boolean);
    const moduleIds =
      (item.moduleIds?.length
        ? item.moduleIds
        : (item.modules ?? []).map((mod) => mod.id).filter(Boolean)).map(String).filter(Boolean);
    return {
      id: item.id,
      name: item.name?.trim() ? item.name : "Adsız alt proje",
      usersLabel,
      modulesLabel,
      userIds,
      moduleIds,
    };
  });

const normalizeSubProjectIdFromRow = (row: any): string => {
  const raw =
    row?.subProjectId ??
    row?.ticketSubProjectId ??
    row?.taskData?.subProjectId ??
    row?.taskData?.ticketSubProjectId;
  if (raw == null) return "";
  const value = String(raw).trim();
  return value;
};

const applySubProjectIdToRow = (rowData: any, next: string) => {
  const value = next?.trim() ? next.trim() : "";
  rowData.subProjectId = value;
  rowData.ticketSubProjectId = value || null;
  if (rowData.taskData) {
    rowData.taskData.subProjectId = value;
    rowData.taskData.ticketSubProjectId = value || null;
  }
};

const normalizeIsSubProjectFromRow = (row: any): boolean => {
  const raw =
    row?.isSubProject ??
    row?.IsSubProject ??
    row?.taskData?.isSubProject ??
    row?.taskData?.IsSubProject;
  if (raw === undefined || raw === null || raw === "") return false;
  return raw === true || raw === "true" || raw === 1 || raw === "1";
};

const hasIsSubProjectField = (row: any): boolean =>
  row?.isSubProject !== undefined ||
  row?.IsSubProject !== undefined ||
  row?.taskData?.isSubProject !== undefined ||
  row?.taskData?.IsSubProject !== undefined;

const applyIsSubProjectToRow = (rowData: any, next: boolean) => {
  rowData.isSubProject = next;
  if (rowData.taskData) rowData.taskData.isSubProject = next;
};

const applyTaskNameToRow = (rowData: any, name: string) => {
  rowData.TaskName = name;
  if (rowData.taskData) rowData.taskData.TaskName = name;
  if (rowData.ganttProperties) rowData.ganttProperties.taskName = name;
};

const applyResourcesToRow = (rowData: any, next: GanttResourcePoolItem[]) => {
  rowData.resources = next;
  if (rowData.taskData) rowData.taskData.resources = next;
  if (rowData.ganttProperties) rowData.ganttProperties.resourceInfo = next;
};

const readUserIdFromObject = (
  user: { id?: string | null } | Record<string, unknown> | null | undefined,
): string => {
  if (!user || typeof user !== "object") return "";
  const o = user as Record<string, unknown>;
  const raw = o.id ?? o.Id ?? o.userId ?? o.UserId;
  const value = raw == null ? "" : String(raw).trim();
  return !value || value === "undefined" || value === "null" ? "" : value;
};

const resolveSubProjectUserIds = (item: {
  userIds?: string[];
  users?: { id?: string | null }[];
}): string[] => {
  const fromIds = (item.userIds ?? []).map(String).map((id) => id.trim()).filter(Boolean);
  if (fromIds.length > 0) return fromIds;
  return (item.users ?? []).map((user) => readUserIdFromObject(user)).filter(Boolean);
};

/** Syncfusion eklemede taskData.resources çoğu zaman [] gelir; boş dizi gerçek kaynakları ezmesin. */
const pickNonEmptyResources = (row: any): unknown => {
  const candidates = [
    row?.resources,
    row?.ganttProperties?.resourceInfo,
    row?.taskData?.resources,
    row?.taskData?.ganttProperties?.resourceInfo,
  ];
  for (const candidate of candidates) {
    if (Array.isArray(candidate) && candidate.length > 0) return candidate;
    if (typeof candidate === "string" && candidate.trim().length > 0) return candidate;
  }
  return undefined;
};

const usersFromSubProject = (
  subProjectId: string,
  subProjects: TicketSubProjectDto[],
): NonNullable<ProjectTasksUpdateDto["users"]> | undefined => {
  if (!subProjectId) return undefined;
  const wanted = subProjectId.toLowerCase();
  const item = subProjects.find((sub) => String(sub.id).toLowerCase() === wanted);
  if (!item) return undefined;
  const seen = new Set<string>();
  const users: NonNullable<ProjectTasksUpdateDto["users"]> = [];
  for (const raw of resolveSubProjectUserIds(item)) {
    const id = String(raw).trim();
    if (!id) continue;
    const key = id.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    users.push({ id });
  }
  return users.length > 0 ? users : undefined;
};

const resolveSubProjectModuleIdList = (
  item: { moduleIds?: string[]; modules?: { id?: string | null; name?: string | null }[] },
  moduleList: GanttModuleOption[],
): string[] => {
  const fromIds = (item.moduleIds ?? []).map(String).filter(Boolean);
  if (fromIds.length > 0) return resolveToModuleIds(fromIds, moduleList);
  const fromModules = (item.modules ?? [])
    .map((mod) => String(mod.id ?? mod.name ?? ""))
    .filter(Boolean);
  return resolveToModuleIds(fromModules, moduleList);
};

const buildResourcesFromUserIds = (
  userIds: string[],
  resourcePool: GanttResourcePoolItem[],
): GanttResourcePoolItem[] => {
  const seen = new Set<string>();
  const out: GanttResourcePoolItem[] = [];
  for (const raw of userIds) {
    const id = String(raw ?? "").trim();
    if (!id) continue;
    const key = id.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const pool = resourcePool.find((r) => String(r.id ?? "").toLowerCase() === key);
    out.push(pool ? { ...pool } : { id });
  }
  return out;
};

const applySubProjectFieldsToRow = (
  rowData: any,
  item: {
    name?: string;
    userIds?: string[];
    users?: { id?: string | null }[];
    moduleIds?: string[];
    modules?: { id?: string | null; name?: string | null }[];
  },
  resourcePool: GanttResourcePoolItem[],
  moduleList: GanttModuleOption[],
) => {
  const name = item.name?.trim();
  if (name) applyTaskNameToRow(rowData, name);
  applyModuleIdsToRow(rowData, resolveSubProjectModuleIdList(item, moduleList));
  applyResourcesToRow(rowData, buildResourcesFromUserIds(resolveSubProjectUserIds(item), resourcePool));
};

const getOpenGanttDialogModule = (): any | undefined => {
  const ganttEl = document.getElementById(GANTT_INSTANCE_ID);
  return (ganttEl as any)?.ej2_instances?.[0]?.editModule?.dialogModule;
};

const syncGanttDialogTaskNameInput = (name: string) => {
  const dialog = document.querySelector<HTMLElement>(".e-dialog.e-popup-open");
  if (!dialog) return;
  const input = dialog.querySelector<HTMLInputElement>(
    `#${GANTT_INSTANCE_ID}TaskName, input[name="TaskName"], input[id$="TaskName"]`,
  );
  if (!input) return;
  const inst = (input as any).ej2_instances?.[0];
  if (inst) {
    try {
      inst.value = name;
      inst.dataBind?.();
    } catch {
      input.value = name;
    }
  } else {
    input.value = name;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }
  input.closest(".e-float-input, .e-control-wrapper")?.classList.add("e-valid-input");
};

const syncGanttDialogResourceSelection = (
  userIds: string[],
  resourcePool: GanttResourcePoolItem[],
) => {
  const selected = buildResourcesFromUserIds(userIds, resourcePool);
  const dialogModule = getOpenGanttDialogModule();
  if (dialogModule) {
    dialogModule.ganttResources = selected.slice();
  }

  const gridEl = document.getElementById(`${GANTT_INSTANCE_ID}ResourcesTabContainer`);
  const grid = (gridEl as any)?.ej2_instances?.[0];
  if (!grid) return;

  const wanted = new Set(userIds.map((id) => String(id).toLowerCase()));
  const records: any[] = grid.getCurrentViewRecords?.() ?? [];
  const indexes: number[] = [];
  records.forEach((data, index) => {
    const id = String(data?.taskData?.id ?? data?.id ?? "").toLowerCase();
    if (id && wanted.has(id)) indexes.push(index);
  });

  try {
    grid.clearSelection?.();
    if (indexes.length === 0) return;
    if (typeof grid.selectRows === "function") {
      grid.selectRows(indexes);
    } else {
      indexes.forEach((index) => grid.selectRow?.(index));
    }
  } catch {
    /* kaynak ızgarası henüz hazır olmayabilir */
  }

  if (dialogModule) {
    dialogModule.ganttResources = selected.slice();
  }
};

const syncGanttDialogTabsFromSubProject = (
  rowData: any,
  item: GanttSubProjectListItem,
  context: GanttSubProjectEditorContext,
) => {
  const name = item.name?.trim() ?? "";
  if (name) syncGanttDialogTaskNameInput(name);
  refreshGanttDialogModuleStatusEditors(rowData, context.moduleList);
  syncGanttDialogResourceSelection(item.userIds, context.resourcePool);
};

const applySelectedSubProjectFieldsToRow = (
  rowData: any,
  subProjects: TicketSubProjectDto[],
  resourcePool: GanttResourcePoolItem[],
  moduleList: GanttModuleOption[],
) => {
  const subId = normalizeSubProjectIdFromRow(rowData);
  if (!subId) return;
  const item = subProjects.find((sub) => String(sub.id) === subId);
  if (!item) return;
  applySubProjectFieldsToRow(rowData, item, resourcePool, moduleList);
};

const renderSubProjectEditor = (
  host: HTMLElement,
  rowData: any,
  items: GanttSubProjectListItem[],
  context?: GanttSubProjectEditorContext,
) => {
  host.innerHTML = "";
  host.className = "gantt-subproject-editor";
  host.style.width = "100%";
  host.closest(".e-edit-form-column")?.classList.add("gantt-subproject-tab-column");

  const selected = normalizeSubProjectIdFromRow(rowData);

  const syncIsSubProjectFromSelection = (subProjectId: string) => {
    applyIsSubProjectToRow(rowData, Boolean(subProjectId));
    if (context?.moduleList) {
      refreshGanttDialogModuleStatusEditors(rowData, context.moduleList);
    }
  };

  if (items.length === 0) {
    const empty = document.createElement("p");
    empty.className = "gantt-subproject-empty";
    empty.textContent = "Bu projeye bağlı alt proje bulunamadı.";
    host.appendChild(empty);
    applySubProjectIdToRow(rowData, "");
    syncIsSubProjectFromSelection("");
    return;
  }

  syncIsSubProjectFromSelection(selected);

  const list = document.createElement("div");
  list.className = "gantt-subproject-list";
  list.setAttribute("role", "radiogroup");
  list.setAttribute("aria-label", "Alt proje seçin");

  const syncSelectedClass = () => {
    list.querySelectorAll<HTMLElement>(".gantt-subproject-item").forEach((itemEl) => {
      const input = itemEl.querySelector<HTMLInputElement>('input[type="radio"]');
      itemEl.classList.toggle("is-selected", Boolean(input?.checked));
    });
  };

  const appendOption = (id: string, title: string, metaLines?: string[]) => {
    const itemEl = document.createElement("label");
    itemEl.className = "gantt-subproject-item";
    itemEl.tabIndex = 0;

    const radio = document.createElement("input");
    radio.type = "radio";
    radio.name = GANTT_SUBPROJECT_RADIO_NAME;
    radio.value = id;
    radio.checked = selected === id;
    radio.setAttribute("aria-label", title);
    radio.addEventListener("change", () => {
      applySubProjectIdToRow(rowData, id);
      syncIsSubProjectFromSelection(id);
      syncSelectedClass();
      if (!id || !context) return;
      const selectedItem = items.find((item) => item.id === id);
      if (!selectedItem) return;
      applySubProjectFieldsToRow(
        rowData,
        selectedItem,
        context.resourcePool,
        context.moduleList,
      );
      syncGanttDialogTabsFromSubProject(rowData, selectedItem, context);
    });

    const body = document.createElement("div");
    body.className = "gantt-subproject-item-body";

    const nameEl = document.createElement("span");
    nameEl.className = "gantt-subproject-item-name";
    nameEl.textContent = title;
    body.appendChild(nameEl);

    (metaLines ?? []).forEach((line) => {
      const meta = document.createElement("span");
      meta.className = "gantt-subproject-item-meta";
      meta.textContent = line;
      body.appendChild(meta);
    });

    itemEl.append(radio, body);
    itemEl.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      radio.checked = true;
      radio.dispatchEvent(new Event("change"));
    });
    list.appendChild(itemEl);
  };

  appendOption("", "Seçilmedi");
  items.forEach((item) => {
    appendOption(item.id, item.name, [
      `Çalışanlar: ${item.usersLabel}`,
      `Modüller: ${item.modulesLabel}`,
    ]);
  });

  host.appendChild(list);
  if (!items.some((item) => item.id === selected)) {
    applySubProjectIdToRow(rowData, "");
    syncIsSubProjectFromSelection("");
  }
  syncSelectedClass();
};

const readSubProjectIdFromDialogElement = (
  root: HTMLElement | null | undefined,
): string | undefined => {
  if (!root) return undefined;
  const checked = root.querySelector<HTMLInputElement>(
    `input[name="${GANTT_SUBPROJECT_RADIO_NAME}"]:checked`,
  );
  if (!checked) return undefined;
  return checked.value ?? "";
};

const mergeDialogSubProjectIntoSaveData = (
  data: any,
  subProjects: TicketSubProjectDto[] = [],
  resourcePool: GanttResourcePoolItem[] = [],
  moduleList: GanttModuleOption[] = [],
) => {
  const editor = document.querySelector<HTMLElement>(
    ".e-dialog.e-popup-open .gantt-subproject-editor",
  );
  const fromDom = readSubProjectIdFromDialogElement(editor);
  if (fromDom !== undefined) {
    applySubProjectIdToRow(data, fromDom);
  } else {
    applySubProjectIdToRow(data, normalizeSubProjectIdFromRow(data));
  }
  applyIsSubProjectToRow(data, Boolean(normalizeSubProjectIdFromRow(data)));
  applySelectedSubProjectFieldsToRow(data, subProjects, resourcePool, moduleList);
};

const refreshGanttDialogSubProjectEditor = (
  rowData: any,
  items: GanttSubProjectListItem[],
  context?: GanttSubProjectEditorContext,
) => {
  document
    .querySelectorAll<HTMLElement>(".e-dialog.e-popup-open .gantt-subproject-editor")
    .forEach((host) => {
      renderSubProjectEditor(host, rowData, items, context);
    });
};

function ProjectChart() {
  const ganttRef = useRef<GanttComponent>(null);
  /** Unmount sonrası stale state update'leri engellemek için mounted bayrağı */
  const isMountedRef = useRef(true);
  useEffect(() => {
    isMountedRef.current = true;
    return () => { isMountedRef.current = false; };
  }, []);
  /**
   * create/update sonrası fetch ile veri bağlanana kadar bekleyip dataBound'da
   * ilgili dalı (kök başlıktan itibaren) expandByID ile açıyoruz.
   */
  const ganttAfterDataBoundRef = useRef<{ expandPathTaskIds: number[] } | null>(null);
  /**
   * dataBound ilk veri yüklemesinden sonra da Syncfusion spinner'ını temizlemeli.
   * tearDownAfterDataBoundRef=true ise dataBound'da tearDown çağrılır ve flag sıfırlanır.
   */
  const tearDownAfterDataBoundRef = useRef(false);
  /** Rebind Syncfusion'da yatay kaydırmayı sıfırlayabilir; setProjectData öncesi yakalanan konum burada geri yüklenir. */
  const restoreChartScrollLeftRef = useRef<number | null>(null);
  /**
   * Eski (kanıtlanmış) mekanizma: expand durumu veri üzerinden DEĞİL, Syncfusion'ın
   * kendi iç durumu üzerinden yönetilir. Her programatik setProjectData öncesi o anki
   * açık dallar yakalanır; dataBound'da collapseAll + expandByID ile geri yüklenir.
   * İlk yüklemede set boş olduğundan ağaç kapalı başlar. null = kullanıcı etkileşimi
   * kaynaklı dataBound, dokunma.
   */
  const restoreExpandedTaskIdsRef = useRef<Set<number> | null>(null);
  /** Restore sırasında expandByID 'expanded' event'i tetikler; otomatik kaydırmayı bastır. */
  const isRestoringTreeRef = useRef(false);
  const handleGanttDataBound = () => {
    // İlk yüklemeden sonra ya da explicit olarak işaretlendiyse spinner temizle
    if (tearDownAfterDataBoundRef.current) {
      tearDownAfterDataBoundRef.current = false;
      requestAnimationFrame(() => {
        tearDownSyncfusionBlockingUi(ganttRef.current);
      });
    }

    const pending = ganttAfterDataBoundRef.current;
    ganttAfterDataBoundRef.current = null;
    const restoreExpanded = restoreExpandedTaskIdsRef.current;
    restoreExpandedTaskIdsRef.current = null;
    const restoreLeft = restoreChartScrollLeftRef.current;
    restoreChartScrollLeftRef.current = null;
    if (!pending && restoreExpanded == null && restoreLeft == null) return;

    /** Tam veri bağlandıktan sonra ağaç işlemlerini bir sonraki frame'e erteler; UI thread'i kısa keser. */
    requestAnimationFrame(() => {
      isRestoringTreeRef.current = true;
      try {
        if (restoreExpanded != null) {
          ganttRef.current?.collapseAll();
          for (const taskId of restoreExpanded) {
            ganttRef.current?.expandByID(taskId);
          }
        }
        if (pending) {
          for (const taskId of pending.expandPathTaskIds) {
            ganttRef.current?.expandByID(taskId);
          }
        }
      } catch {
        /* veri / tree henüz hazır değilse */
      } finally {
        isRestoringTreeRef.current = false;
      }
      restoreChartScrollLeft(ganttRef.current, restoreLeft);
      requestAnimationFrame(() => {
        tearDownSyncfusionBlockingUi(ganttRef.current);
      });
    });
  };
  /** GetTaskModules sonuçları (liste endpoint'i modül döndürmeyebilir) */
  const taskModuleIdsCacheRef = useRef<Map<string, string[]>>(new Map());
  const [projectData, setProjectData] = useState<any[]>([]);
  const projectDataRef = useRef<any[]>([]);
  /**
   * Gantt dataSource referansı tam yüklemede değişir; yerel satır yamasında aynı kalır.
   * Böylece kayıttan sonra tüm ağaç rebind + collapseAll olmaz (çok görevde Durum şablonları
   * React portal ile yeniden bağlanmıyordu).
   */
  const ganttDataSourceRef = useRef<any[]>([]);
  /** updateRecordByID / satır yenileme actionBegin beforeSave'i tekrar tetiklemesin. */
  const isApplyingLocalPatchRef = useRef(false);
  const isUpdatingTaskRef = useRef(false);
  useEffect(() => {
    projectDataRef.current = projectData;
  }, [projectData]);

  const commitLocalGanttRowPatch = (taskGuid: string, patch: Record<string, unknown>) => {
    const src =
      ganttDataSourceRef.current.length > 0
        ? ganttDataSourceRef.current
        : projectDataRef.current;
    const idx = src.findIndex(
      (t: any) => String(t.Id).toLowerCase() === taskGuid.toLowerCase(),
    );
    if (idx < 0) return;

    const nextRow = { ...src[idx], ...patch };
    src[idx] = nextRow;
    ganttDataSourceRef.current = src;

    const gantt = ganttRef.current as any;
    isApplyingLocalPatchRef.current = true;
    try {
      const rec = applyLocalPatchToGanttRecord(gantt, nextRow, patch);
      const viewData = gantt?.currentViewData;
      const viewIndex = Array.isArray(viewData)
        ? viewData.findIndex(
            (r: any) => Number(r?.ganttProperties?.taskId ?? r?.TaskID) === Number(nextRow.TaskID),
          )
        : -1;
      if (viewIndex >= 0) {
        gantt.chartRowsModule?.refreshRow?.(viewIndex);
        gantt.treeGrid?.grid?.refreshRow?.(viewIndex);
      }
      const paintId = rec?.ganttProperties?.taskId ?? nextRow.TaskID;
      paintGanttProjectStatusCell(gantt, paintId, nextRow);
      paintGanttSubProjectRow(gantt, paintId, nextRow);
      requestAnimationFrame(() => {
        paintGanttProjectStatusCell(gantt, paintId, nextRow);
        paintGanttSubProjectRow(gantt, paintId, nextRow);
      });
    } catch {
      /* Gantt kaydı yoksa React state yeterli */
    } finally {
      isApplyingLocalPatchRef.current = false;
    }

    setProjectData(src.slice());
  };

  useEffect(() => {
    const root = document.getElementById(GANTT_INSTANCE_ID);
    if (!root) return;

    const handleDialogTabClick = (event: MouseEvent) => {
      const tabItem = (event.target as HTMLElement).closest(".e-toolbar-item");
      const tabLabel = (
        tabItem?.querySelector(".e-tab-text")?.textContent ?? ""
      )
        .trim()
        .toLocaleUpperCase("tr-TR");
      if (!tabLabel) return;

      const gantt = ganttRef.current as any;
      const row =
        gantt?.editModule?.dialogModule?.processedRecord ??
        gantt?.editModule?.editedRecord;
      if (!row) return;

      if (tabLabel === "MODÜLLER") {
        const taskGuid = row?.Id ?? row?.taskData?.Id ?? row?.taskData?.id;
        const existingChecklistRow = projectDataRef.current.find(
          (t: any) => taskGuid && String(t.Id).toLowerCase() === String(taskGuid).toLowerCase(),
        );
        if (existingChecklistRow) {
          hydrateMissingChecklist(row, existingChecklistRow);
          hydrateMissingLiveDate(row, existingChecklistRow);
        }
        const moduleList = moduleDataRef.current as GanttModuleOption[];
        if (taskGuid) {
          const cached = taskModuleIdsCacheRef.current.get(String(taskGuid));
          if (cached?.length) {
            applyModuleIdsToRow(row, resolveToModuleIds(cached, moduleList));
          } else {
            const fromRow = resolveToModuleIds(normalizeModuleIdsFromRow(row), moduleList);
            if (fromRow.length) applyModuleIdsToRow(row, fromRow);
          }
        }
        requestAnimationFrame(() => {
          refreshGanttDialogModuleStatusEditors(row, moduleList);
        });
        return;
      }

      if (tabLabel === "ALT PROJE") {
        requestAnimationFrame(() => {
          refreshGanttDialogSubProjectEditor(
            row,
            mapTicketSubProjectsForGantt(subProjectsRef.current),
            {
              resourcePool: resourcesRef.current as GanttResourcePoolItem[],
              moduleList: moduleDataRef.current as GanttModuleOption[],
            },
          );
        });
      }
    };

    root.addEventListener("click", handleDialogTabClick);
    return () => root.removeEventListener("click", handleDialogTabClick);
  }, []);
  const [pdfDialogOpen, setPdfDialogOpen] = useState(false);
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const isMyUserProjectsView = location.pathname.startsWith("/myUserProjects");

  // Kritik ID'ler URL'de, display bilgileri state'te (F5 sonrası da çalışır);
  // yeni sekmede açılan linkler state taşımadığından wcn/pn/psn query param'ları fallback olarak kullanılır.
  const workCompanyId = searchParams.get("cid");
  const projectId = searchParams.get("pid");
  const workCompanyName: string =
    location.state?.workCompanyName ?? searchParams.get("wcn") ?? "";
  const projectName: string = location.state?.projectName ?? searchParams.get("pn") ?? "";
  const projectSubName: string | undefined =
    location.state?.projectSubName ?? searchParams.get("psn") ?? undefined;
  const [pdfSettings, setPdfSettings] = useState({
    fileName: ``,
    pageSize: "A0",
    includeHiddenColumn: true,
    enableFooter: false,
    enableHeader: true,
    predecessorLines: true,
  });
  const dispatch = useBusy();
  const dispatchAlert = useAlert();
  const navigate = useNavigate();
  const [resources, setResources] = useState<UserAppDtoOnlyNameId[]>([
    {
      id: "",
      userName: "",
      firstName: "",
      lastName: "",
    },
  ]);
  const [moduleData, setModuleData] = useState<any[]>([]);
  /**
   * Syncfusion column edit template'leri ilk render'da setup edilir ve sonraki prop değişikliklerini
   * takip etmez. moduleDataRef her zaman güncel listeyi tutar; write() içinde ref.current okunarak
   * "No records found" sorunu çözülür.
   */
  const moduleDataRef = useRef<any[]>([]);
  useEffect(() => { moduleDataRef.current = moduleData; }, [moduleData]);
  const resourcesRef = useRef<UserAppDtoOnlyNameId[]>(resources);
  useEffect(() => { resourcesRef.current = resources; }, [resources]);
  const subProjectsRef = useRef<TicketSubProjectDto[]>([]);
  const [excelDialogOpen, setExcelDialogOpen] = useState(false);
  const [excelSettings, setExcelSettings] = useState({
    fileName1: ``,
  });
  const [childBatchDialogOpen, setChildBatchDialogOpen] = useState(false);
  const [childBatchCount, setChildBatchCount] = useState(1);
  const [childBatchParentTaskData, setChildBatchParentTaskData] = useState<any>(null);
  const excelImportInputRef = useRef<HTMLInputElement>(null);
  const excelImportParentRef = useRef<any>(null);
  const resourceFields: ResourceFieldsModel = {
    id: "id",
    name: "fullName", //yaklasık line 226 da resourcesWithFullName oluşturuluyor. sonrasında buraya binding ediliyor
  };

  const ganttStats = useMemo(
    () => buildProjectGanttStats(projectData, resources),
    [projectData, resources],
  );

  type ChartTab = "gantt" | "personnel";
  const [activeTab, setActiveTab] = useState<ChartTab>("gantt");

  const isProcessingTaskRef = useRef(false); // * burada flag-based locking yapıyoruz bu sayede aynı anda birden fazla task oluşturulamaz.

  /** Manuel expand sonrası açılan dalın barı ekran dışındaysa grafiği oraya kaydır. */
  const onRowExpanded = (args: any) => {
    // Expand all ve programatik restore sırasında da tetiklenir; o durumlarda kaydırma.
    if (isRestoringTreeRef.current) return;
    const gantt = ganttRef.current as any;
    if (gantt?.ganttChartModule?.isExpandAll) return;
    scrollChartToTaskIfHidden(ganttRef.current, args?.data);
  };

  const onRowSelected = async (args: any) => {
    const row = args?.data;
    scrollChartToTaskIfHidden(ganttRef.current, row);
    const taskGuid = row?.taskData?.Id ?? row?.taskData?.id ?? row?.Id ?? row?.id;
    if (!taskGuid) return;
    const cached = taskModuleIdsCacheRef.current.get(taskGuid);
    // Boş cache ile erken çıkma — liste endpoint'i modül döndürmemiş olabilir
    if (cached && cached.length > 0) {
      return;
    }
    try {
      const config = getConfiguration();
      const api = new ProjectTasksApi(config);
      const res = await api.apiProjectTasksGetTaskModulesGet(taskGuid);
      const ids = resolveToModuleIds(
        (res.data ?? []).map(String).filter(Boolean),
        moduleDataRef.current as GanttModuleOption[],
      );
      taskModuleIdsCacheRef.current.set(taskGuid, ids);

      // KRİTİK: Modül listesi satırdakiyle aynıysa (çoğunlukla ikisi de boş) rebind YAPMA.
      // Aksi halde modülü olmayan bir göreve her tıklandığında tüm Gantt yeniden render
      // ediliyor ve o sırada yapılan expand tıklamaları yutuluyordu.
      const existingRow = projectDataRef.current.find((t: any) => t.Id === taskGuid);
      const currentIds = normalizeModuleIdsFromRow(existingRow);
      const unchanged =
        currentIds.length === ids.length && currentIds.every((v) => ids.includes(v));
      if (unchanged) return;

      commitLocalGanttRowPatch(String(taskGuid), {
        moduleIds: ids.slice(),
        modules: ids.slice(),
      });
    } catch {
      /* sessiz: modüller grid için isteğe bağlı */
    }
  };
  useEffect(function ExportFileName() {
    if (!workCompanyName || !projectName) return;
    const suffix = projectSubName ? `_${projectSubName}` : "";
    const baseName = `${workCompanyName}_${projectName}${suffix}`;
    setPdfSettings((prev) => ({ ...prev, fileName: baseName }));
    setExcelSettings((prev) => ({ ...prev, fileName1: baseName }));
  }, [workCompanyName, projectName, projectSubName]);

  useEffect(() => {
    if (!workCompanyId || !projectId) {
      dispatchAlert({
        message:
          "Şirket ve proje seçimi yapılmadığı için, dashboard sayfasına yönlendiriliyorsunuz.",
        type: "error",
      });
      navigate(isMyUserProjectsView ? "/myUserProjects" : "/projectmanagement");
      return;
    }
    // Önce kaynaklar (resources + modules) paralel yüklenir, ardından proje verisi çekilir.
    // Bu sıralama; resources prop'u hazır olmadan setProjectData çağrısının Gantt'a iki ayrı
    // prop güncellemesi göndererek data-binding'i yarıda kesmesini önler.
    const init = async () => {
      ganttDataSourceRef.current = [];
      setProjectData([]);
      await Promise.all([fetchModulesData(), fetchProjectUsersData(), fetchSubProjectsData()]);
      if (!isMountedRef.current) return;
      await fetchProjectData({ clearModuleCache: true, showBusy: true });
    };
    init();
  }, [workCompanyId, projectId]); // eslint-disable-line react-hooks/exhaustive-deps

  const handlePdfDialogClose = () => {
    setPdfDialogOpen(false);
    requestAnimationFrame(() => tearDownSyncfusionBlockingUi(ganttRef.current));
  };

  const handleExcelDialogClose = () => {
    setExcelDialogOpen(false);
    requestAnimationFrame(() => tearDownSyncfusionBlockingUi(ganttRef.current));
  };

  const handlePdfSettingsChange = (prop: string) => (event: any) => {
    setPdfSettings({
      ...pdfSettings,
      [prop]:
        prop === "enableFooter" || prop === "enableHeader" || prop === "predecessorLines"
          ? event.target.checked
          : event.target.value,
    });
  };

  const handleExportPDF = async () => {
    if (ganttRef.current) {
      try {
        const exportProperties: PdfExportProperties = {
          fileName: `${pdfSettings.fileName}.pdf`, // Dosya adında da Türkçe karakter olabilir
          pageSize: pdfSettings.pageSize as any,
          includeHiddenColumn: pdfSettings.includeHiddenColumn,
          enableFooter: pdfSettings.enableFooter,
          enableHeader: true,
          fitToWidthSettings: {
            isFitToWidth: pdfSettings.pageSize === "A0",
          },
          showPredecessorLines: pdfSettings.predecessorLines,
          pageOrientation: "Landscape",
          header: {
            fromTop: 0,
            height: pdfSettings.pageSize === "A0" ? 350 : 200,
            contents: [
              {
                type: "Image",
                src: photoBase64,
                position: {
                  x: pdfSettings.pageSize === "A0" ? 4400 : pdfSettings.pageSize === "A4" ? 970 : 0,
                  y: 0,
                },
                size: {
                  height: pdfSettings.pageSize === "A0" ? 350 : 200,
                  width: pdfSettings.pageSize === "A0" ? 1000 : 500,
                },
                style: {},
              },
            ],
          },
          ganttStyle: {
            font: new PdfTrueTypeFont(font, 12, PdfFontStyle.Bold),
          },
        };

        ganttRef.current.pdfExport(exportProperties);
        handlePdfDialogClose();
      } catch (error) {
        console.error("PDF'ye dışa aktarma sırasında hata:", error);
        dispatchAlert({
          message: "PDF dışa aktarma işlemi sırasında bir hata oluştu. Lütfen tekrar deneyin.",
          type: "error",
        });
      }
    }
  };

  const toolbarClick = (args: any) => {
    if (ganttRef.current) {
      if (args.item.id === ganttRef.current.element.id + "_pdfexport") {
        tearDownSyncfusionBlockingUi(ganttRef.current);
        setPdfDialogOpen(true);
      } else if (args.item.id === ganttRef.current.element.id + "_excelexport") {
        tearDownSyncfusionBlockingUi(ganttRef.current);
        setExcelDialogOpen(true);
      } else if (
        args.item.id === ganttRef.current.element.id + "_expandall" ||
        args.item.id === ganttRef.current.element.id + "_collapseall"
      ) {
        // Expand/Collapse all yatay kaydırmayı en başa sıfırlıyor; konum geri yüklenir.
        const left = captureChartScrollLeft(ganttRef.current);
        requestAnimationFrame(() => {
          requestAnimationFrame(() => restoreChartScrollLeft(ganttRef.current, left));
        });
        window.setTimeout(() => restoreChartScrollLeft(ganttRef.current, left), 150);
      }
    }
  };

  const handleExcelSettingsChange = (prop: string) => (event: any) => {
    setExcelSettings({
      ...excelSettings,
      [prop]: event.target.value,
    });
  };

  const handleExcelExport = () => {
    if (ganttRef.current) {
      try {
        // * ilgili değiştirmeler bu kısmından exportPropoerties içinde yapılır.
        const exportProperties: ExcelExportProperties = {
          fileName: `${excelSettings.fileName1}.xlsx`, // Dosya adında da Türkçe karakter olabilir
          includeHiddenColumn: true,
          enableFilter: true,
          // columns: [
          //   { field: 'id', headerText: 'ID' },
          //   { field: 'TaskName', headerText: 'Başlık' },
          //   { field: 'Notes', headerText: 'Notlar' },
          // ] as unknown as Column[],
        };

        ganttRef.current.excelExport(exportProperties);
        handleExcelDialogClose();
      } catch (error) {
        console.error("Excel dışa aktarma sırasında hata:", error);
        dispatchAlert({
          message: "Excel dışa aktarma işlemi sırasında bir hata oluştu. Lütfen tekrar deneyin.",
          type: "error",
        });
      }
    }
  };

  const fetchProjectUsersData = async () => {
    try {
      if (!projectId) {
        dispatchAlert({
          message: "Proje ID'si bulunamadı. Kullanıcı verileri yüklenemedi.",
          type: "error",
        });
        return;
      }

      dispatch({ isBusy: true });
      const config = getConfiguration();
      const api = new ProjectTasksApi(config);
      const response = await api.apiProjectTasksGetProjectUsersGet(projectId);

      if (!response.data || !Array.isArray(response.data)) {
        dispatchAlert({
          message: "Proje kullanıcıları yüklenirken bir hata oluştu.",
          type: "error",
        });
        return;
      }

      const resourcesWithFullName = response.data.map((user) => ({
        ...user,
        fullName: `${user.firstName} ${user.lastName}`,
      }));

      if (isMountedRef.current) setResources(resourcesWithFullName);
    } catch (error) {
      console.error("Error fetching project users data:", error);
      dispatchAlert({
        message: "Proje kullanıcıları yüklenirken bir hata oluştu.",
        type: "error",
      });
    } finally {
      dispatch({ isBusy: false });
    }
  };

  const fetchModulesData = async () => {
    try {
      dispatch({ isBusy: true });
      const config = getConfiguration();
      const api = new ModuleApi(config);
      const response = await api.apiModuleGetActiveModulesGet();

      if (!response.data || !Array.isArray(response.data)) {
        dispatchAlert({
          message: "Modüller yüklenirken bir hata oluştu.",
          type: "error",
        });
        return;
      }
      if (isMountedRef.current) setModuleData(normalizeActiveModulesFromApi(response.data));
    } catch (error) {
      dispatchAlert({
        message: "Modüller yüklenirken bir hata oluştu.",
        type: "error",
      });
    } finally {
      dispatch({ isBusy: false });
    }
  };

  const fetchSubProjectsData = async () => {
    if (!projectId) {
      subProjectsRef.current = [];
      return;
    }
    try {
      const data = await fetchTicketSubProjectsByProject(projectId);
      subProjectsRef.current = data ?? [];
    } catch (error) {
      console.error("Error fetching sub projects:", error);
      subProjectsRef.current = [];
      dispatchAlert({
        message: "Alt projeler yüklenirken bir hata oluştu.",
        type: "error",
      });
    }
  };

  const turkishToLatin = (text: string) => {
    const turkishToLatinMap = {
      İ: "I",
      ı: "i",
      Ş: "S",
      ş: "s",
      Ğ: "G",
      ğ: "g",
      Ü: "U",
      ü: "u",
      Ö: "O",
      ö: "o",
      Ç: "C",
      _: " ",
    };
    return text.replace(
      /[İıŞşĞğÜüÖöÇç_]/g,
      (match) => turkishToLatinMap[match as keyof typeof turkishToLatinMap] || match
    );
  };

  type FetchProjectDataOptions = { clearModuleCache?: boolean; showBusy?: boolean; _retryCount?: number };

  const fetchProjectData = async (options?: FetchProjectDataOptions): Promise<any[] | undefined> => {
    const showBusy = options?.showBusy !== false;
    const retryCount = options?._retryCount ?? 0;
    try {
      if (!projectId || !workCompanyId) {
        dispatchAlert({
          message: "Proje ve şirket seçimi zorunludur.",
          type: "error",
        });
        return undefined;
      }

      if (showBusy) {
        dispatch({ isBusy: true });
      }
      if (options?.clearModuleCache) {
        taskModuleIdsCacheRef.current.clear();
      }
      const config = getConfiguration();
      const api = new ProjectTasksApi(config);
      const responseData = isMyUserProjectsView
        ? await fetchMyGanttTasks(projectId)
        : (await api.apiProjectTasksGet(projectId)).data;
      if (!responseData || !Array.isArray(responseData)) {
        dispatchAlert({
          message: "Proje verileri yüklenirken bir hata oluştu.",
          type: "error",
        });
        return undefined;
      }

      // /myUserProjects: backend GetMyGanttTasks already scopes to accessible users
      // (login user + department hierarchy). Client-side login-user filter would hide team tasks.
      const scopedData = responseData;

      // Rebind öncesi mevcut açık dallar ve yatay kaydırma yakalanır; dataBound'da
      // collapseAll + expandByID ile geri yüklenir. İlk yüklemede set boş → ağaç kapalı başlar.
      restoreExpandedTaskIdsRef.current = captureExpandedTaskIds(ganttRef.current);
      restoreChartScrollLeftRef.current = captureChartScrollLeft(ganttRef.current);
      const transformedData = scopedData.map((task: any) => {
        // Ensure users is always defined, even if it comes as null or undefined
        const users = task.Users || task.users || [];
        const modulesArray = extractModuleIdsFromApiTask(
          task,
          moduleDataRef.current as GanttModuleOption[],
        );
        const taskGuid = String(task.id ?? task.Id ?? "");
        if (taskGuid) {
          taskModuleIdsCacheRef.current.set(taskGuid, modulesArray.slice());
        }
        // Eski çalışan kodla birebir aynı dönüşüm: TaskID ve ParentID API'den geldiği
        // gibi (taskId number, parentId string) aktarılır — Syncfusion bu karışık
        // tiplerle eşleştirmeyi kendisi yapar; dönüştürmek davranışı değiştiriyor.
        return {
          Id: task.id,
          TaskID: task.taskId,
          TaskName: turkishToLatin(task.name),
          StartDate: task.startDate,
          Duration: task.duration,
          Progress: task.progress,
          Predecessor: task.predecessor,
          ParentID: task.parentId,
          Notes: task.notes,
          IsManual: task.isManual,
          resources: users,
          modules: modulesArray,
          moduleIds: modulesArray.slice(),
          projectStatus: extractProjectStatusFromApiTask(task),
          ...extractChecklistFromApiTask(task),
          liveDate: readLiveDateFromRow(task),
          isSubProject: Boolean(task.isSubProject ?? task.IsSubProject),
          subProjectId: String(
            task.ticketSubProjectId ?? task.TicketSubProjectId ?? task.subProjectId ?? "",
          ),
        };
      });
      const ascendingData = transformedData.sort((a: any, b: any) => a.TaskID - b.TaskID);
      if (!isMountedRef.current) return undefined;
      // dataBound ateşlendiğinde Syncfusion işini bitirmiş olacak; orada tearDown yap.
      tearDownAfterDataBoundRef.current = true;
      ganttDataSourceRef.current = ascendingData;
      setProjectData(ascendingData);
      return ascendingData;
    } catch (error) {
      // 1 kez otomatik yeniden dene (token doğrulama gecikmesi veya geçici ağ hatası için)
      if (retryCount < 1 && isMountedRef.current) {
        await new Promise<void>((res) => setTimeout(res, 700));
        if (!isMountedRef.current) return undefined;
        return fetchProjectData({ ...options, showBusy: false, _retryCount: retryCount + 1 });
      }
      console.error("Error fetching project data:", error);
      if (isMountedRef.current) {
        dispatchAlert({
          message: "Proje verileri yüklenirken bir hata oluştu.",
          type: "error",
        });
      }
      tearDownAfterDataBoundRef.current = false; // hata → dataBound bekleme, hemen temizle
      requestAnimationFrame(() => tearDownSyncfusionBlockingUi(ganttRef.current));
      return undefined;
    } finally {
      if (showBusy && retryCount === 0) {
        dispatch({ isBusy: false });
      }
      // Güvenlik ağı: hata yolunda (flag=false) hemen temizle; başarı yolunda (flag=true)
      // dataBound'a 600ms öncelik ver — erken tearDown Syncfusion'ın data-binding sürecini kesebilir.
      if (!tearDownAfterDataBoundRef.current) {
        requestAnimationFrame(() => tearDownSyncfusionBlockingUi(ganttRef.current));
      } else {
        setTimeout(() => {
          if (tearDownAfterDataBoundRef.current) {
            tearDownAfterDataBoundRef.current = false;
            tearDownSyncfusionBlockingUi(ganttRef.current);
          }
        }, 600);
      }
    }
  };


  const taskFields: TaskFieldsModel = {
    id: "TaskID",
    name: "TaskName",
    startDate: "StartDate",
    duration: "Duration",
    endDate: "EndDate",
    progress: "Progress",
    dependency: "Predecessor",
    parentID: "ParentID", // buraya parentId alanı gösterilir
    milestone: "Milestone",
    notes: "Notes",
    manual: "IsManual",
    resourceInfo: "resources",

    // taskId: "TaskID",
  };

  const labelSettings: LabelSettingsModel = {
    rightLabel: "${taskData.TaskName}",
    taskLabel: "${Progress}%",
  };

  // Bağımlılık yok — moduleDataRef.current her zaman güncel veriyi tutar,
  // Syncfusion column editor setup'ını yalnızca ilk render'da yaptığı için memo stabil olmalı.
  const moduleIdsColumnEdit = useMemo(
    () => ({
      create: () => {
        const el = document.createElement("div");
        el.className = "gantt-module-status-editor";
        el.style.width = "100%";
        return el;
      },
      write: (args: { column: any; rowData: any; element: HTMLElement }) => {
        (args.element as any).__ganttEditRowData = args.rowData;
        renderModuleStatusEditor(
          args.element,
          args.rowData,
          moduleDataRef.current as GanttModuleOption[],
        );
      },
      read: (element: HTMLElement, value?: unknown) => {
        const status = readProjectStatusFromCompositeElement(element);
        const checklist = readTaskChecklistFromElement(element);
        const rowData = (element as any).__ganttEditRowData;
        if (rowData) {
          if (status !== undefined) applyProjectStatusToRow(rowData, status);
          if (checklist) applyTaskChecklistToRow(rowData, checklist);
        }
        let raw: string[] = [];
        if (Array.isArray(value)) {
          raw = value.filter(Boolean).map(String);
        } else {
          const moduleHost =
            element.querySelector<HTMLElement>(".gantt-module-status-row__modules") ?? element;
          const inst = (moduleHost as any).ej2_instances?.[0];
          const v = inst?.value ?? [];
          raw = Array.isArray(v) ? v.map(String).filter(Boolean) : v ? [String(v)] : [];
        }
        return resolveToModuleIds(raw, moduleDataRef.current as GanttModuleOption[]);
      },
    }),
    [] // eslint-disable-line react-hooks/exhaustive-deps
  );

  const subProjectColumnEdit = useMemo(
    () => ({
      create: () => {
        const el = document.createElement("div");
        el.className = "gantt-subproject-editor";
        el.style.width = "100%";
        return el;
      },
      write: (args: { column: any; rowData: any; element: HTMLElement }) => {
        (args.element as any).__ganttEditRowData = args.rowData;
        renderSubProjectEditor(
          args.element,
          args.rowData,
          mapTicketSubProjectsForGantt(subProjectsRef.current),
          {
            resourcePool: resourcesRef.current as GanttResourcePoolItem[],
            moduleList: moduleDataRef.current as GanttModuleOption[],
          },
        );
      },
      read: (element: HTMLElement) => {
        const fromDom = readSubProjectIdFromDialogElement(element);
        const rowData = (element as any).__ganttEditRowData;
        const next = fromDom !== undefined ? fromDom : normalizeSubProjectIdFromRow(rowData);
        if (rowData) {
          applySubProjectIdToRow(rowData, next);
          applyIsSubProjectToRow(rowData, Boolean(next));
        }
        return next;
      },
    }),
    [] // eslint-disable-line react-hooks/exhaustive-deps
  );

  const projectStatusColumnEdit = useMemo(
    () => ({
      create: () => {
        const el = document.createElement("div");
        el.className = "gantt-module-status-row__status";
        return el;
      },
      write: (args: { rowData: any; element: HTMLElement }) => {
        appendStatusDropDown(args.element, args.rowData);
      },
      read: (element: HTMLElement) => {
        const select = element.querySelector<HTMLSelectElement>(
          "select.gantt-module-status-select",
        );
        if (select) return parseStatusSelectValue(select.value);
        return normalizeProjectStatusFromRow((element as any).__ganttEditRowData);
      },
    }),
    [] // eslint-disable-line react-hooks/exhaustive-deps
  );

  const editSettings: EditSettingsModel = isMyUserProjectsView
    ? {
        allowAdding: false,
        allowEditing: false,
        allowDeleting: false,
        allowTaskbarEditing: false,
        showDeleteConfirmDialog: false,
        allowNextRowEdit: false,
        mode: "Auto",
        newRowPosition: "Child",
      }
    : {
        allowAdding: true,
        allowEditing: true,
        allowDeleting: true,
        allowTaskbarEditing: true,
        showDeleteConfirmDialog: true,
        allowNextRowEdit: true,
        mode: "Dialog",
        newRowPosition: "Child",
      };

  const editDialogFields: EditDialogFieldSettingsModel[] = [
    { type: "General" as DialogFieldType, headerText: "Genel", fields: GANTT_GENERAL_DIALOG_FIELDS },
    { type: "Custom" as DialogFieldType, headerText: "Alt Proje", fields: ["subProjectId"] },
    { type: "Dependency" as DialogFieldType, headerText: "Bağımlılık" },
    { type: "Resources" as DialogFieldType, headerText: "Kaynaklar", additionalParams: RESOURCES_ADDITIONAL_PARAMS },
    { type: "Notes" as DialogFieldType, headerText: "Notlar" },
    { type: "Custom" as DialogFieldType, headerText: "Modüller", fields: ["moduleIds"] },
  ];
  const addDialogFields: AddDialogFieldSettingsModel[] = [
    { type: "General" as DialogFieldType, headerText: "Genel", fields: GANTT_GENERAL_DIALOG_FIELDS },
    { type: "Custom" as DialogFieldType, headerText: "Alt Proje", fields: ["subProjectId"] },
    { type: "Dependency" as DialogFieldType, headerText: "Bağımlılık" },
    { type: "Resources" as DialogFieldType, headerText: "Kaynaklar", additionalParams: RESOURCES_ADDITIONAL_PARAMS },
    { type: "Notes" as DialogFieldType, headerText: "Notlar" },
    { type: "Custom" as DialogFieldType, headerText: "Modüller", fields: ["moduleIds"] },
  ];
  const toolbarOptions = isMyUserProjectsView
    ? [
        "ExpandAll",
        "CollapseAll",
        "Search",
        "ZoomIn",
        "ZoomOut",
        "ZoomToFit",
        "PrevTimeSpan",
        "NextTimeSpan",
        "ExcelExport",
        "PdfExport",
      ]
    : [
        "Add",
        "Edit",
        "Delete",
        "Update",
        "Cancel",
        "ExpandAll",
        "CollapseAll",
        "Search",
        "ZoomIn",
        "ZoomOut",
        "ZoomToFit",
        "PrevTimeSpan",
        "NextTimeSpan",
        "ExcelExport",
        "PdfExport",
      ];

  const calculateDuration = (start: Date, end: Date) => {
    const diffTime = end.getTime() - start.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return diffDays > 0 ? diffDays : 0;
  };

  /** API: Duration zorunlu ve 0 olamaz (InsertTask / UpdateTask doğrulaması). */
  const durationForInsert = (start: Date, end: Date) => Math.max(1, calculateDuration(start, end));

  /** Gantt aynı gün start/end veya milestone'da Duration=0 üretebilir; formdaki/kayıtlı süre tercih edilir. */
  const resolveDurationForApi = (taskData: any, start: Date, end: Date, existing: any) =>
    parsePositiveDuration(taskData?.Duration) ??
    parsePositiveDuration(taskData?.duration) ??
    parsePositiveDuration(taskData?.ganttProperties?.duration) ??
    parsePositiveDuration(existing?.Duration) ??
    durationForInsert(start, end);

  /** C# tarafı ParentId string bekliyor (taskId / üst görev kimliği). */
  const parentIdForInsert = (parentID: unknown): string | undefined => {
    if (parentID === null || parentID === undefined || parentID === "") return undefined;
    return String(parentID);
  };

  /** Gantt bazen resources'u dizi, bazen virgüllü string verir; API TaskUsersDto[] bekler. */
  const usersForInsert = (rawResources: unknown): ProjectTasksInsertDto["users"] =>
    normalizeGanttTaskUsers(rawResources, resources);

  type CreateTaskOptions = {
    silent?: boolean;
    skipFetch?: boolean;
    /** Batch insert sırasında henüz projectData'da olmayan yeni ebeveyn TaskID'leri. */
    knownParentTaskIds?: Set<number>;
  };

  const createTask = async (args: any, options?: CreateTaskOptions) => {
    if (isMyUserProjectsView) return;
    try {
      if (isProcessingTaskRef.current) {
        dispatchAlert({
          message: "Bir görev oluşturulurken hata oluştu. Lütfen daha sonra tekrar deneyin.",
          type: "error",
        });
        return false;
      }
      if (!projectId) {
        dispatchAlert({
          message: "Proje ID'si bulunamadı. Görev oluşturulamadı.",
          type: "error",
        });
        return false;
      }

      if (!args.taskData) {
        dispatchAlert({
          message: "Görev verileri eksik. Görev oluşturulamadı.",
          type: "error",
        });
        return false;
      }
      if (args.taskData.ParentID) {
        // ! KRİTİK : Eğer Alt Alan eklenmek istiyorsa ve herhangi bir hatadan dolayı parentId null ise, alert ver yoksa proje patlar.
        const parentIdNum = Number(args.taskData.ParentID);
        const parentTask = projectData.find(
          (task: any) => Number(task.TaskID) === parentIdNum
        );
        const parentKnown =
          Boolean(parentTask) || Boolean(options?.knownParentTaskIds?.has(parentIdNum));
        if (!parentKnown) {
          dispatchAlert({
            message: "Üst görev bulunamadı. Görev oluşturulamadı.",
            type: "error",
          });
          return false;
        }
      }
      if (args.taskData.TaskID) {
        // ! KRİTİK : Eğer oluşturulmak istenen göreve ait taskId varsa yani duplicate durumu söz konusu ise, alert ver yoksa proje patlar.
        const task = projectData.find((task: any) => task.TaskID === args.taskData.TaskID);
        if (task) {
          dispatchAlert({
            message: "Oluşturulmak istenen göreve ait Id zaten mevcut. Görev oluşturulamadı.",
            type: "error",
          });
          return false;
        }
      }
      if (!args.taskData.StartDate || !args.taskData.EndDate) {
        dispatchAlert({
          message: "StartDate ve EndDate zorunludur.",
          type: "error",
        });
        return false;
      }
      isProcessingTaskRef.current = true;
      const startDate = new Date(args.taskData.StartDate);
      const endDate = new Date(args.taskData.EndDate);

      const calculatedDuration = durationForInsert(startDate, endDate);

      const config = getConfiguration();
      const moduleIdsPayload = resolveToModuleIds(
        normalizeModuleIdsFromRow(args),
        moduleDataRef.current as GanttModuleOption[],
      );

      const pickedName = pickEditedTaskName(args, args.taskData);
      const taskName = pickedName.trim().length > 0 ? pickedName : "New Task";

      const body: ProjectTasksInsertDto = {
        duration: calculatedDuration,
        isManual: args.taskData.IsManual,
        name: `${turkishToLatin(taskName)}`,
        parentId: parentIdForInsert(args.taskData.ParentID),
        startDate: args.taskData.StartDate as string,
        predecessor: args.taskData.Predecessor ?? undefined,
        progress: args.taskData.Progress,
        notes: args.taskData.Notes,
        projectId: projectId,
        milestone: args.taskData.Milestone,
        taskId: args.taskData.TaskID,
        users: usersFromSubProject(
          normalizeSubProjectIdFromRow(args),
          subProjectsRef.current,
        ) ?? usersForInsert(pickNonEmptyResources(args)),
        moduleIds: moduleIdsPayload,
        projectStatus: normalizeProjectStatusFromRow(args.taskData) ?? normalizeProjectStatusFromRow(args),
        ...resolveChecklistForSave(args.taskData ?? args, args),
        liveDate: resolveLiveDateForSave(args.taskData ?? args, args),
        isSubProject:
          normalizeIsSubProjectFromRow(args) || Boolean(normalizeSubProjectIdFromRow(args)),
      };

      const api = new ProjectTasksApi(config);
      await api.apiProjectTasksPost(body);
      if (!options?.skipFetch) {
        const data = await fetchProjectData({ clearModuleCache: false, showBusy: true });
        const tid = args.taskData?.TaskID;
        if (data && tid != null) {
          ganttAfterDataBoundRef.current = {
            expandPathTaskIds: getAncestorTaskIdsToExpandForTask(Number(tid), data),
          };
        }
      }
      if (!options?.silent) {
        dispatchAlert({
          message: "Görev başarıyla oluşturuldu.",
          type: "success",
        });
      }
      return true;
    } catch (error) {
      console.error("Error creating task:", error);
      dispatchAlert({
        message: "Görev oluşturulurken bir hata oluştu.",
        type: "error",
      });
      return false;
    } finally {
      isProcessingTaskRef.current = false;
      requestAnimationFrame(() => {
        tearDownSyncfusionBlockingUi(ganttRef.current);
      });
    }
  };

  /** Child ile tek görev eklerken kullanılan createTask yolunu, seçilen adet kadar tekrarlar (beforeAdd ile aynı API gövdesi). */
  const createMultipleChildTasks = async () => {
    if (isProcessingTaskRef.current) {
      dispatchAlert({
        message: "Bir görev işlemi sürüyor. Lütfen bekleyin.",
        type: "error",
      });
      return;
    }
    if (!projectId || !childBatchParentTaskData) {
      dispatchAlert({
        message: "Üst görev veya proje bulunamadı.",
        type: "error",
      });
      return;
    }
    const parentTd = childBatchParentTaskData;
    const parentTask = projectData.find((task: any) => task.TaskID === Number(parentTd.TaskID));
    if (!parentTask) {
      dispatchAlert({
        message: "Üst görev bulunamadı. Görev oluşturulamadı.",
        type: "error",
      });
      return;
    }
    const count = Math.max(1, Math.min(30, Math.floor(Number(childBatchCount)) || 1));

    const start = getTodayForGantt();
    const end = new Date(start);
    end.setDate(end.getDate() + 1);

    let maxId = projectData.reduce(
      (max: number, t: any) => Math.max(max, Number(t.TaskID) || 0),
      0
    );

    dispatch({ isBusy: true });
    try {
      for (let i = 0; i < count; i++) {
        maxId += 1;
        const taskData: any = {
          TaskID: maxId,
          TaskName: turkishToLatin(`New Task`),
          StartDate: formatLocalDateForApi(start),
          EndDate: formatLocalDateForApi(end),
          ParentID: parentTd.TaskID,
          Progress: 0,
          Predecessor: undefined,
          Notes: "",
          IsManual: parentTd.IsManual ?? false,
          Milestone: false,
          resources: undefined,
          moduleIds: [],
          modules: [],
        };

        const ok = await createTask({ taskData }, { silent: true, skipFetch: true });
        if (!ok) {
          return;
        }
      }
      const data = await fetchProjectData({ clearModuleCache: false, showBusy: false });
      const parentTid = childBatchParentTaskData?.TaskID;
      if (data && parentTid != null) {
        ganttAfterDataBoundRef.current = {
          expandPathTaskIds: getAncestorTaskIdsToExpandForTask(Number(parentTid), data),
        };
      }
      setChildBatchDialogOpen(false);
      setChildBatchParentTaskData(null);
      dispatchAlert({
        message: `${count} alt görev oluşturuldu.`,
        type: "success",
      });
    } finally {
      dispatch({ isBusy: false });
      requestAnimationFrame(() => {
        tearDownSyncfusionBlockingUi(ganttRef.current);
      });
    }
  };

  const openExcelImportPicker = (parentTd: any) => {
    if (isMyUserProjectsView) return;
    if (!projectId || parentTd?.TaskID == null) {
      dispatchAlert({
        message: "Üst görev veya proje bulunamadı.",
        type: "error",
      });
      return;
    }
    excelImportParentRef.current = parentTd;
    excelImportInputRef.current?.click();
  };

  /** Excel A2+ satırlarını seçilen görevin altına mevcut ProjectTasks API ile ekler (şema değişikliği yok). */
  const importExcelTasksAsChildren = async (file: File, parentTd: any) => {
    if (isMyUserProjectsView) return;
    if (isProcessingTaskRef.current) {
      dispatchAlert({
        message: "Bir görev işlemi sürüyor. Lütfen bekleyin.",
        type: "error",
      });
      return;
    }
    if (!projectId || parentTd?.TaskID == null) {
      dispatchAlert({
        message: "Üst görev veya proje bulunamadı.",
        type: "error",
      });
      return;
    }
    if (!isExcelImportFileName(file.name)) {
      dispatchAlert({
        message: "Lütfen .xlsx, .xls veya .csv dosyası seçin.",
        type: "error",
      });
      return;
    }

    const parentTid = Number(parentTd.TaskID);
    const parentTask = projectDataRef.current.find(
      (task: any) => Number(task.TaskID) === parentTid,
    );
    if (!parentTask) {
      dispatchAlert({
        message: "Üst görev bulunamadı. Görev oluşturulamadı.",
        type: "error",
      });
      return;
    }

    let taskNames: string[] = [];
    try {
      const buffer = await file.arrayBuffer();
      taskNames = parseProjectTaskNamesFromExcel(buffer);
    } catch (error) {
      console.error("Error reading excel import file:", error);
      dispatchAlert({
        message: "Excel dosyası okunamadı.",
        type: "error",
      });
      return;
    }

    if (taskNames.length === 0) {
      dispatchAlert({
        message: "Excel dosyasında A2 ve sonrasında görev adı bulunamadı.",
        type: "error",
      });
      return;
    }

    const start = getTodayForGantt();
    const end = new Date(start);
    end.setDate(end.getDate() + 1);

    let maxId = projectDataRef.current.reduce(
      (max: number, t: any) => Math.max(max, Number(t.TaskID) || 0),
      0,
    );
    let createdCount = 0;

    dispatch({ isBusy: true });
    try {
      for (const rawName of taskNames) {
        maxId += 1;
        const taskName = rawName.trim().length > 0 ? rawName.trim() : "New Task";
        const taskData: any = {
          TaskID: maxId,
          TaskName: turkishToLatin(taskName),
          StartDate: formatLocalDateForApi(start),
          EndDate: formatLocalDateForApi(end),
          ParentID: parentTid,
          Progress: 0,
          Predecessor: undefined,
          Notes: "",
          IsManual: parentTd.IsManual ?? false,
          Milestone: false,
          resources: undefined,
          moduleIds: [],
          modules: [],
        };

        const ok = await createTask({ taskData }, { silent: true, skipFetch: true });
        if (!ok) {
          if (createdCount > 0) {
            await fetchProjectData({ clearModuleCache: false, showBusy: false });
            dispatchAlert({
              message: `${createdCount} görev içe aktarıldı, kalanlar oluşturulamadı.`,
              type: "error",
            });
          }
          return;
        }
        createdCount += 1;
      }

      const data = await fetchProjectData({ clearModuleCache: false, showBusy: false });
      if (data) {
        ganttAfterDataBoundRef.current = {
          expandPathTaskIds: getAncestorTaskIdsToExpandForTask(parentTid, data),
        };
      }
      dispatchAlert({
        message:
          createdCount === 1
            ? "1 görev Excel'den içe aktarıldı."
            : `${createdCount} görev Excel'den içe aktarıldı.`,
        type: "success",
      });
    } finally {
      dispatch({ isBusy: false });
      requestAnimationFrame(() => {
        tearDownSyncfusionBlockingUi(ganttRef.current);
      });
    }
  };

  const handleExcelImportFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    const parentTd = excelImportParentRef.current;
    excelImportParentRef.current = null;
    if (!file || !parentTd) return;
    void importExcelTasksAsChildren(file, parentTd);
  };

  /** Kopyalanan görev adı ağacını, Add > Child kurallarıyla seçilen görevin altına ekler. */
  const pasteCopiedTasksAsChildren = async (parentTd: any) => {
    if (isMyUserProjectsView) return;
    if (isProcessingTaskRef.current) {
      dispatchAlert({
        message: "Bir görev işlemi sürüyor. Lütfen bekleyin.",
        type: "error",
      });
      return;
    }
    const copiedTree = readCopiedGanttTasksFromStorage();
    if (copiedTree.length === 0) {
      dispatchAlert({
        message: "Yapıştırılacak kopyalanmış görev bulunamadı.",
        type: "error",
      });
      return;
    }
    if (!projectId || parentTd?.TaskID == null) {
      dispatchAlert({
        message: "Üst görev veya proje bulunamadı.",
        type: "error",
      });
      return;
    }
    const parentTid = Number(parentTd.TaskID);
    const parentTask = projectDataRef.current.find(
      (task: any) => Number(task.TaskID) === parentTid,
    );
    if (!parentTask) {
      dispatchAlert({
        message: "Üst görev bulunamadı. Görev oluşturulamadı.",
        type: "error",
      });
      return;
    }

    const start = getTodayForGantt();
    const end = new Date(start);
    end.setDate(end.getDate() + 1);

    let maxId = projectDataRef.current.reduce(
      (max: number, t: any) => Math.max(max, Number(t.TaskID) || 0),
      0,
    );
    const knownParentTaskIds = new Set<number>([parentTid]);
    const totalCount = countCopiedGanttTaskNodes(copiedTree);
    let createdCount = 0;

    const createCopiedNodes = async (
      nodes: CopiedGanttTaskNode[],
      parentTaskId: number,
    ): Promise<boolean> => {
      for (const node of nodes) {
        maxId += 1;
        const newId = maxId;
        const taskName =
          typeof node.name === "string" && node.name.trim().length > 0
            ? node.name.trim()
            : "New Task";
        const taskData: any = {
          TaskID: newId,
          TaskName: turkishToLatin(taskName),
          StartDate: formatLocalDateForApi(start),
          EndDate: formatLocalDateForApi(end),
          ParentID: parentTaskId,
          Progress: 0,
          Predecessor: undefined,
          Notes: "",
          IsManual: parentTd.IsManual ?? false,
          Milestone: false,
          resources: undefined,
          moduleIds: [],
          modules: [],
        };

        const ok = await createTask({ taskData }, { silent: true, skipFetch: true, knownParentTaskIds });
        if (!ok) return false;
        createdCount += 1;
        knownParentTaskIds.add(newId);
        if (node.children.length > 0) {
          const childOk = await createCopiedNodes(node.children, newId);
          if (!childOk) return false;
        }
      }
      return true;
    };

    dispatch({ isBusy: true });
    try {
      const ok = await createCopiedNodes(copiedTree, parentTid);
      if (createdCount > 0) {
        const data = await fetchProjectData({ clearModuleCache: false, showBusy: false });
        if (data) {
          ganttAfterDataBoundRef.current = {
            expandPathTaskIds: getAncestorTaskIdsToExpandForTask(parentTid, data),
          };
        }
      }
      if (!ok) {
        if (createdCount > 0) {
          dispatchAlert({
            message: `${createdCount} görev yapıştırıldı, kalanlar oluşturulamadı.`,
            type: "error",
          });
        }
        return;
      }
      dispatchAlert({
        message:
          totalCount === 1
            ? "Görev yapıştırıldı."
            : `${totalCount} görev yapıştırıldı.`,
        type: "success",
      });
    } finally {
      dispatch({ isBusy: false });
      requestAnimationFrame(() => {
        tearDownSyncfusionBlockingUi(ganttRef.current);
      });
    }
  };

  const updateTask = async (
    args: any,
    options?: { skipFetch?: boolean },
  ): Promise<boolean> => {
    if (isMyUserProjectsView) return false;
    if (isUpdatingTaskRef.current || isApplyingLocalPatchRef.current) return false;
    const nested = args?.taskData && typeof args.taskData === "object" ? args.taskData : null;
    const taskData = nested ? { ...nested, ...args } : args;
    if (!projectId) {
      dispatchAlert({
        message: "Proje ID'si bulunamadı. Görev güncellenemedi.",
        type: "error",
      });
      return false;
    }

    const taskGuid = resolveGanttTaskGuid(args, projectDataRef.current);
    if (!taskGuid) {
      dispatchAlert({
        message: "Görev verileri eksik. Görev güncellenemedi.",
        type: "error",
      });
      return false;
    }
    if (!taskData.StartDate || !taskData.EndDate) {
      dispatchAlert({
        message: "StartDate ve EndDate zorunludur.",
        type: "error",
      });
      return false;
    }

    isUpdatingTaskRef.current = true;
    dispatch({ isBusy: true });
    try {
      const startDate = new Date(taskData.StartDate);
      const endDate = new Date(taskData.EndDate);

      const existing = projectDataRef.current.find(
        (t: any) => String(t.Id).toLowerCase() === taskGuid.toLowerCase(),
      ) as any;
      const calculatedDuration = resolveDurationForApi(taskData, startDate, endDate, existing);

      const moduleIdsPayload = resolveToModuleIds(
        normalizeModuleIdsFromRow(taskData),
        moduleDataRef.current as GanttModuleOption[],
      );

      const config = getConfiguration();
      const subProjectUsers = usersFromSubProject(
        normalizeSubProjectIdFromRow(taskData),
        subProjectsRef.current,
      );
      const resourceValue = pickNonEmptyResources(taskData);
      const hasResourcePayload = resourceValue !== undefined;
      const usersPayload =
        subProjectUsers ??
        (hasResourcePayload
          ? normalizeGanttTaskUsers(resourceValue, resourcesRef.current as GanttResourcePoolItem[])
          : normalizeGanttTaskUsers(existing?.resources, resourcesRef.current as GanttResourcePoolItem[]));

      const body: ProjectTasksUpdateDto = {
        id: taskGuid,
        name:
          taskData.TaskName != null && String(taskData.TaskName).trim().length > 0
            ? taskData.TaskName
            : String(existing?.TaskName ?? ""),
        startDate: taskData.StartDate,
        projectId: projectId,
        duration: calculatedDuration,
        progress: taskData.Progress,
        predecessor: taskData.Predecessor ?? "",
        // API parentId'yi string bekler; ParentID grid tarafında sayıya normalize edildi.
        parentId: isRootParentId(taskData.ParentID) ? null : String(taskData.ParentID),
        milestone: taskData.Milestone ?? false,
        notes: taskData.Notes,
        isManual: taskData.IsManual,
        taskId: taskData.TaskID,
        users: usersPayload,
        moduleIds: moduleIdsPayload,
        projectStatus:
          normalizeProjectStatusFromRow(taskData) ?? existing?.projectStatus ?? null,
        ...resolveChecklistForSave(taskData, existing),
        liveDate: resolveLiveDateForSave(taskData, existing),
        isSubProject: hasIsSubProjectField(taskData)
          ? normalizeIsSubProjectFromRow(taskData)
          : Boolean(existing?.isSubProject),
      };

      const api = new ProjectTasksApi(config);
      await api.apiProjectTasksPut(body);
      const ep = existing?.ParentID;
      const ap = taskData.ParentID;
      const parentUnchanged =
        !!existing &&
        ((isRootParentId(ep) && isRootParentId(ap)) ||
          (!isRootParentId(ep) && !isRootParentId(ap) && Number(ep) === Number(ap)));
      const taskIdUnchanged =
        existing && Number(existing.TaskID) === Number(taskData.TaskID);

      if (existing && parentUnchanged && taskIdUnchanged) {
        const patch = buildLocalRowPatchFromTaskData(taskData, calculatedDuration, existing);
        patch.Id = taskGuid;
        /** API'ye giden değerler anlık UI için tek doğruluk kaynağı; Syncfusion save sonrası taskData boşalabiliyor. */
        if (body.name != null && String(body.name).trim().length > 0) {
          patch.TaskName = body.name;
        }
        if (body.startDate != null) patch.StartDate = body.startDate;
        if (body.duration != null) patch.Duration = body.duration;
        if (body.progress !== undefined && body.progress !== null) patch.Progress = body.progress;
        if (body.predecessor !== undefined) patch.Predecessor = body.predecessor;
        if (body.parentId !== undefined && body.parentId !== null) patch.ParentID = body.parentId;
        if (body.notes !== undefined) patch.Notes = body.notes;
        if (body.milestone !== undefined && body.milestone !== null) patch.Milestone = body.milestone;
        if (body.isManual !== undefined && body.isManual !== null) patch.IsManual = body.isManual;
        // API'ye sadece id gider; satırda isim gösterebilmek için kaynak havuzundan zenginleştirilir.
        if (body.users !== undefined) {
          patch.resources = buildResourcesFromUserIds(
            body.users.map((user) => readUserIdFromObject(user)),
            resourcesRef.current as GanttResourcePoolItem[],
          );
        }
        patch.moduleIds = moduleIdsPayload.slice();
        patch.modules = moduleIdsPayload.slice();
        patch.projectStatus =
          normalizeProjectStatusFromRow(taskData) ?? existing?.projectStatus ?? null;
        Object.assign(patch, resolveChecklistForSave(taskData, existing));
        patch.liveDate = resolveLiveDateForSave(taskData, existing);
        patch.isSubProject = body.isSubProject ?? false;
        // Tam rebind + collapseAll yapma: çok görevde Durum/Modül React şablonları boş kalıyordu.
        commitLocalGanttRowPatch(taskGuid, patch);
        taskModuleIdsCacheRef.current.set(taskGuid, ((patch.moduleIds as string[]) ?? []).slice());
      } else if (!options?.skipFetch) {
        const data = await fetchProjectData({ clearModuleCache: false, showBusy: false });
        const tid = taskData?.TaskID;
        if (data && tid != null) {
          ganttAfterDataBoundRef.current = {
            expandPathTaskIds: getAncestorTaskIdsToExpandForTask(Number(tid), data),
          };
        }
      }
      return true;
    } catch (error) {
      console.error("Error updating task:", error);
      dispatchAlert({
        message: "Görev güncellenirken bir hata oluştu.",
        type: "error",
      });
      return false;
    } finally {
      isUpdatingTaskRef.current = false;
      dispatch({ isBusy: false });
      requestAnimationFrame(() => {
        tearDownSyncfusionBlockingUi(ganttRef.current);
      });
    }
  };

  const deleteTask = async (args: any) => {
    if (isMyUserProjectsView) return;
    if (!Array.isArray(args) || args.length === 0) {
      dispatchAlert({
        message: "Silinecek görev bulunamadı.",
        type: "error",
      });
      return;
    }

    const idArray = args.map((obj: any) => {
      if (!obj || !obj.taskData || !obj.taskData.Id) {
        throw new Error("Geçersiz görev verisi");
      }
      return obj.taskData.Id;
    });

    if (idArray.length === 0) {
      dispatchAlert({
        message: "Silinecek görev bulunamadı.",
        type: "error",

      });
      return;
    }

    dispatch({ isBusy: true });
    try {
      const config = getConfiguration();
      const api = new ProjectTasksApi(config);
      await api.apiProjectTasksDelete(idArray);
      await fetchProjectData({ clearModuleCache: false, showBusy: false });
      dispatchAlert({
        message: "Görev(ler) başarıyla silindi.",
        type: "success",
      });
    } catch (error) {
      console.error("Error deleting task:", error);
      dispatchAlert({
        message: "Görev silinirken bir hata oluştu.",
        type: "error",
      });
    } finally {
      dispatch({ isBusy: false });
      requestAnimationFrame(() => {
        tearDownSyncfusionBlockingUi(ganttRef.current);
      });
    }
  };

  // Add custom date format handler
  const handleDateFormat = (args: any) => {
    if (args.columnName === "StartDate" && args.value) {
      try {
        // Ensure proper date format handling
        const date = new Date(args.value);
        if (!isNaN(date.getTime())) {
          // Format as yyyy-MM-dd
          const year = date.getFullYear();
          const month = String(date.getMonth() + 1).padStart(2, "0");
          const day = String(date.getDate()).padStart(2, "0");
          args.value = `${year}-${month}-${day}`;
        }
      } catch (error) {
        console.error("Error formatting date:", error);
      }
    }
  };

  const actionBegin = async (args: any) => {
    if (isMyUserProjectsView) {
      if (
        args.requestType === "beforeAdd" ||
        args.requestType === "beforeDelete" ||
        args.requestType === "beforeSave" ||
        args.requestType === "beginEdit" ||
        args.requestType === "add" ||
        args.requestType === "save" ||
        args.requestType === "delete" ||
        args.requestType === "beforeDrop"
      ) {
        args.cancel = true;
      }
      return;
    }

    if (isApplyingLocalPatchRef.current) {
      if (args.requestType === "beforeSave" || args.requestType === "save") {
        args.cancel = true;
      }
      return;
    }

    // Handle date format for edit dialog
    if (args.requestType === "beginEdit" || args.requestType === "add") {
      handleDateFormat(args);
    }

    if (args.requestType === "beforeAdd") {
      args.cancel = true; // SENKRON OLARAK İLK BURADA İPTAL EDİN
      mergeDialogModuleIdsIntoSaveData(args.data, moduleDataRef.current as GanttModuleOption[]);
      mergeDialogProjectStatusIntoSaveData(args.data);
      mergeDialogSubProjectIntoSaveData(
        args.data,
        subProjectsRef.current,
        resourcesRef.current as GanttResourcePoolItem[],
        moduleDataRef.current as GanttModuleOption[],
      );
      await createTask(args.data);
      releaseGanttAfterAsyncToolbarAction(ganttRef.current);

    } else if (args.requestType === "beforeDelete") {
      args.cancel = true; // ÖNCE İPTAL EDİN
      await deleteTask(args.data);
      releaseGanttAfterAsyncToolbarAction(ganttRef.current);

    } else if (args.requestType === "beforeSave") {
      args.cancel = true; // ÇOK ÖNEMLİ: await'ten ÖNCE yazılmalı!
      mergeDialogModuleIdsIntoSaveData(args.data, moduleDataRef.current as GanttModuleOption[]);
      mergeDialogProjectStatusIntoSaveData(args.data);
      mergeDialogSubProjectIntoSaveData(
        args.data,
        subProjectsRef.current,
        resourcesRef.current as GanttResourcePoolItem[],
        moduleDataRef.current as GanttModuleOption[],
      );
      await updateTask(args.data);

      // İşlem bitince diyaloğu manuel kapatın (cancel=true olduğu için açık kalır)
      if (ganttRef.current) {
        try {
          (ganttRef.current as any).editModule?.dialogObj?.hide();
        } catch (e) {
          // Sessizce yut
        }
      }
      releaseGanttAfterAsyncToolbarAction(ganttRef.current);

    } else if (args.requestType === "beforeOpenAddDialog") {
      applyTodayAsDefaultTaskDates(args.rowData);
      applySubProjectIdToRow(args.rowData, "");
      applyIsSubProjectToRow(args.rowData, false);
      await fetchSubProjectsData();
      const pushSubProjects = () =>
        refreshGanttDialogSubProjectEditor(
          args.rowData,
          mapTicketSubProjectsForGantt(subProjectsRef.current),
          {
            resourcePool: resourcesRef.current as GanttResourcePoolItem[],
            moduleList: moduleDataRef.current as GanttModuleOption[],
          },
        );
      requestAnimationFrame(() => {
        requestAnimationFrame(pushSubProjects);
      });
      window.setTimeout(pushSubProjects, 0);
      window.setTimeout(pushSubProjects, 120);
    } else if (args.requestType === "beforeOpenEditDialog") {
      const row = args.rowData;
      const taskGuid = row?.Id ?? row?.taskData?.Id ?? row?.taskData?.id;
      const existingChecklistRow = projectDataRef.current.find(
        (t: any) => taskGuid && String(t.Id).toLowerCase() === String(taskGuid).toLowerCase(),
      );
      if (existingChecklistRow) {
        hydrateMissingChecklist(row, existingChecklistRow);
        hydrateMissingLiveDate(row, existingChecklistRow);
      }
      await fetchSubProjectsData();
      const pushSubProjects = () =>
        refreshGanttDialogSubProjectEditor(
          row,
          mapTicketSubProjectsForGantt(subProjectsRef.current),
          {
            resourcePool: resourcesRef.current as GanttResourcePoolItem[],
            moduleList: moduleDataRef.current as GanttModuleOption[],
          },
        );
      requestAnimationFrame(() => {
        requestAnimationFrame(pushSubProjects);
      });
      window.setTimeout(pushSubProjects, 0);
      window.setTimeout(pushSubProjects, 120);
      if (taskGuid) {
        try {
          const moduleList = moduleDataRef.current as GanttModuleOption[];
          let ids = taskModuleIdsCacheRef.current.get(taskGuid);
          // Boş veya yoksa API'den çek; ad/GUID karışık gelebilir → resolveToModuleIds
          if (!ids || ids.length === 0) {
            const config = getConfiguration();
            const api = new ProjectTasksApi(config);
            const res = await api.apiProjectTasksGetTaskModulesGet(taskGuid);
            ids = resolveToModuleIds(
              (res.data ?? []).map(String).filter(Boolean),
              moduleList,
            );
            taskModuleIdsCacheRef.current.set(taskGuid, ids);
          } else {
            ids = resolveToModuleIds(ids, moduleList);
          }
          applyModuleIdsToRow(row, ids);
          // Dialog write çoğu zaman bu await'ten önce boş value ile çalışır; sekmeye
          // geçince ve sonraki frame'lerde MultiSelect'i yeniden doldur.
          const pushToEditors = () =>
            refreshGanttDialogModuleStatusEditors(row, moduleList);
          requestAnimationFrame(() => {
            requestAnimationFrame(pushToEditors);
          });
          window.setTimeout(pushToEditors, 0);
          window.setTimeout(pushToEditors, 120);
        } catch (e) {
          console.error("GetTaskModules:", e);
        }
      }
    }
  };

  const handleGanttRowDrop = (args: any) => {
    if (isMyUserProjectsView) {
      args.cancel = true;
      return;
    }
    if (String(args?.dropPosition ?? "") === "Invalid") {
      args.cancel = true;
      return;
    }
    const dragged = collectDroppedGanttRecords(args);
    const draggedIds = dragged
      .map((row) => resolveGanttRowTaskId(row))
      .filter((n: number | null): n is number => n != null);
    const newParentId = resolveDropParentTaskId(args);
    if (isInvalidGanttParentMove(draggedIds, newParentId, projectDataRef.current)) {
      args.cancel = true;
      dispatchAlert({
        message: "Bir görevi kendi alt görevlerinin içine taşıyamazsınız.",
        type: "error",
      });
    }
  };

  const persistGanttRowDrop = async (args: any) => {
    if (isMyUserProjectsView) return;
    const dragged = collectDroppedGanttRecords(args);
    const tasks = projectDataRef.current;
    const draggedIds = dragged
      .map((row) => resolveGanttRowTaskId(row))
      .filter((n: number | null): n is number => n != null);
    const rootIds = new Set(filterCopyRootTaskIds(draggedIds, tasks));
    const moves: { rec: any; existing: any; newPid: unknown }[] = [];

    for (const rec of dragged) {
      const tid = resolveGanttRowTaskId(rec);
      if (tid == null || !rootIds.has(tid)) continue;
      const existing = tasks.find((t: any) => Number(t.TaskID) === tid);
      if (!existing) continue;
      const newPid = getGanttRecordParentId(rec);
      const oldPid = existing.ParentID;
      const parentUnchanged =
        (isRootParentId(oldPid) && isRootParentId(newPid)) ||
        (!isRootParentId(oldPid) && !isRootParentId(newPid) && Number(oldPid) === Number(newPid));
      if (parentUnchanged) continue;
      moves.push({ rec, existing, newPid });
    }

    if (moves.length === 0) return;

    dispatch({ isBusy: true });
    let persisted = true;
    try {
      for (const move of moves) {
        const startDate = resolveTaskStartDate(move.rec, move.existing);
        const endDate = resolveTaskEndDate(move.rec, move.existing);
        const ok = await updateTask(
          {
            ...move.existing,
            ParentID: isRootParentId(move.newPid) ? null : move.newPid,
            StartDate: startDate ?? move.existing.StartDate,
            EndDate: endDate,
          },
          { skipFetch: true },
        );
        if (!ok) {
          persisted = false;
          break;
        }
      }
      const lastTid = resolveGanttRowTaskId(moves[moves.length - 1].rec);
      const data = await fetchProjectData({ clearModuleCache: false, showBusy: false });
      if (data && lastTid != null) {
        ganttAfterDataBoundRef.current = {
          expandPathTaskIds: getAncestorTaskIdsToExpandForTask(lastTid, data),
        };
      }
      if (persisted) {
        dispatchAlert({
          message:
            moves.length === 1
              ? "Görev (alt görevleriyle birlikte) taşındı."
              : `${moves.length} görev (alt görevleriyle birlikte) taşındı.`,
          type: "success",
        });
      }
    } catch (error) {
      console.error("Error persisting gantt row drop:", error);
      await fetchProjectData({ clearModuleCache: false, showBusy: false });
      dispatchAlert({
        message: "Görev taşınırken bir hata oluştu.",
        type: "error",
      });
    } finally {
      dispatch({ isBusy: false });
    }
  };

  const actionComplete = (args: any) => {
    if (args.requestType === "save" || args.requestType === "add") {
      if (args.data && args.data.StartDate) {
        handleDateFormat(args.data);
      }
    }
    if (args.requestType === "rowDropped") {
      void persistGanttRowDrop(args);
    }
  };

  const contextMenuItems = useMemo(() => {
    if (isMyUserProjectsView) {
      return [
        "AutoFitAll",
        "AutoFit",
        "SortAscending",
        "SortDescending",
        { text: "Collapse the Row", target: ".e-content", id: "collapserow" },
        { text: "Expand the Row", target: ".e-content", id: "expandrow" },
        { text: "Hide Column", target: ".e-gridheader", id: "hidecols" },
      ];
    }
    const items: any[] = [
      "AutoFitAll",
      "AutoFit",
      "TaskInformation",
      "DeleteTask",
      "Save",
      "Cancel",
      "SortAscending",
      "SortDescending",
    ];
    items.push(
      {
        text: GANTT_COPY_MENU_TEXT,
        target: ".e-content",
        id: GANTT_COPY_MENU_ID,
        iconCss: "e-icons e-copy",
      },
      {
        text: GANTT_PASTE_MENU_TEXT,
        target: ".e-content",
        id: GANTT_PASTE_MENU_ID,
        iconCss: "e-icons e-paste",
      },
    );
    items.push(buildAddMenuWithChildPopup(GANTT_INSTANCE_ID));
    items.push(
      "DeleteDependency",
      "Convert",
      { text: "Collapse the Row", target: ".e-content", id: "collapserow" },
      { text: "Expand the Row", target: ".e-content", id: "expandrow" },
      { text: "Hide Column", target: ".e-gridheader", id: "hidecols" }
    );
    return items;
  }, [isMyUserProjectsView]);

  const handleCopyGanttTasks = (row: any) => {
    const tasks = projectDataRef.current;
    const selectedIds = getSelectedGanttTaskIds(ganttRef.current, row);
    const rootIds = filterCopyRootTaskIds(selectedIds, tasks);
    const tree = rootIds
      .map((id) => buildCopiedGanttTaskTree(id, tasks))
      .filter((n): n is CopiedGanttTaskNode => n != null);

    if (tree.length === 0) {
      dispatchAlert({
        message: "Kopyalanacak görev bulunamadı.",
        type: "error",
      });
      return;
    }

    writeCopiedGanttTasksToStorage(tree);
    const count = countCopiedGanttTaskNodes(tree);
    dispatchAlert({
      message:
        count === 1
          ? "Görev adı kopyalandı."
          : `${count} görev adı (alt görevler dahil) kopyalandı.`,
      type: "success",
    });
  };

  const contextMenuClick = (args: any) => {
    const gid = ganttRef.current?.element?.id;
    if (gid && args.item?.id === `${gid}_contextMenu_${GANTT_CHILD_POPUP_MENU_KEY}`) {
      const row = args.rowData;
      const td = row?.taskData ?? row;
      if (td?.TaskID != null) {
        setChildBatchParentTaskData(td);
        setChildBatchCount(1);
        setChildBatchDialogOpen(true);
      }
      return;
    }
    if (gid && args.item?.id === `${gid}_contextMenu_${GANTT_EXCEL_IMPORT_MENU_KEY}`) {
      const td = args.rowData?.taskData ?? args.rowData;
      if (td?.TaskID != null) {
        openExcelImportPicker(td);
      }
      return;
    }
    if (args.item?.id === GANTT_COPY_MENU_ID) {
      handleCopyGanttTasks(args.rowData);
      return;
    }
    if (args.item?.id === GANTT_PASTE_MENU_ID) {
      const td = args.rowData?.taskData ?? args.rowData;
      if (td?.TaskID != null) {
        void pasteCopiedTasksAsChildren(td);
      }
      return;
    }
    let record = args.rowData;
    if (args.item.id === "collapserow") {
      ganttRef.current?.collapseByID(Number(record.ganttProperties.taskId));
    }
    if (args.item.id === "expandrow") {
      ganttRef.current?.expandByID(Number(record.ganttProperties.taskId));
    }
    if (args.item.id === "hidecols") {
      ganttRef.current?.hideColumn(args.column.headerText);
    }
  };
  const contextMenuOpen = (args: any) => {
    let record = args.rowData;
    if (args.type !== "Header") {
      if (!record?.hasChildRecords) {
        args.hideItems.push("Collapse the Row");
        args.hideItems.push("Expand the Row");
      } else {
        if (record.expanded) {
          args.hideItems.push("Expand the Row");
        } else {
          args.hideItems.push("Collapse the Row");
        }
      }
      if (readCopiedGanttTasksFromStorage().length === 0) {
        args.hideItems.push(GANTT_PASTE_MENU_TEXT);
      }
    }
  };
  const handleTaskbarInfo = (args: any) => {
    const row = args.data;
    if (normalizeIsSubProjectFromRow(row)) {
      const colors = getSubProjectTaskbarColors(row);
      args.taskbarBgColor = colors.bg;
      args.progressBarBgColor = colors.progress;
      args.taskbarBorderColor = colors.border;
      args.taskLabelColor = "#ffffff";
      args.rowElement?.classList?.add("gantt-row--subproject");
      return;
    }

    const progress = row?.Progress;
    if (progress >= 50) {
      args.taskbarBgColor = "#BCCCDC";
    }
  };
  const handleRowDataBound = (args: any) => {
    const rowEl = args?.row as HTMLElement | undefined;
    if (!rowEl) return;
    rowEl.classList.toggle("gantt-row--subproject", normalizeIsSubProjectFromRow(args.data));
  };
  const handleQueryCellInfo = (args: any) => {
    const cell: HTMLElement | undefined = args.cell;
    if (cell?.closest) {
      const rowEl = cell.closest("tr");
      rowEl?.classList.toggle("gantt-row--subproject", normalizeIsSubProjectFromRow(args.data));
    }
    if (args?.column?.field !== "projectStatus") return;
    if (!cell) return;
    cell.innerHTML = renderProjectStatusCellHtml(args.data);
  };
  const handleBackClick = () => {
    const workCompany: WorkCompanyDto = {
      id: workCompanyId ?? undefined,
      name: workCompanyName,
    };
    navigate(isMyUserProjectsView ? "/myUserProjects" : "/projectmanagement", {
      state: {
        showTest: true,
        workCompany,
        projectId,
      },
    });
  };

  const formatOption = { type: "date", format: "dd.MM.yyyy" };
  return (
    <DashboardLayout>
      <DashboardNavbar />
      <style>{customStyles}</style>
      <input
        ref={excelImportInputRef}
        type="file"
        accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv"
        className="hidden"
        aria-hidden="true"
        tabIndex={-1}
        onChange={handleExcelImportFileChange}
      />
      <ShadcnCard className="mb-2 overflow-hidden border-0 shadow-sm ring-1 ring-foreground/8">
        <div className="relative flex items-center gap-0">
          {/* Sol aksan çizgisi */}
          <div className="absolute left-0 top-0 h-full w-1 rounded-l-xl bg-linear-to-b from-blue-500 to-indigo-600" />

          {/* Geri Butonu */}
          <div className="flex items-center pl-5 pr-4">
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={handleBackClick}
              aria-label="Geri git"
              className="size-8 rounded-lg text-muted-foreground transition-all hover:bg-blue-50 hover:text-blue-600 dark:hover:bg-blue-950/40"
            >
              <ArrowLeft className="size-4" />
            </Button>
          </div>

          {/* Dikey Ayırıcı */}
          <div className="h-9 w-px shrink-0 bg-border" />

          {/* İkon + Başlık Bloğu */}
          <div className="flex items-center gap-3 px-4 py-3">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-linear-to-br from-blue-500 to-indigo-600 shadow-sm">
              <FolderKanban className="size-4 text-white" />
            </div>

            <div className="flex flex-col gap-0.5">
              <span className="text-[10px] font-medium uppercase tracking-widest text-muted-foreground">
                {isMyUserProjectsView ? "Görevlerim — Salt Okunur" : "Proje Gantt Grafiği"}
              </span>
              <div className="flex items-center gap-1 text-sm font-semibold text-foreground">
                <span>{workCompanyName || "—"}</span>
                <ChevronRight className="size-3.5 shrink-0 text-muted-foreground/60" />
                <span className="text-foreground/80">{projectName || "—"}</span>
                {projectSubName && (
                  <>
                    <ChevronRight className="size-3.5 shrink-0 text-muted-foreground/60" />
                    <span className="text-foreground/60">{projectSubName}</span>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </ShadcnCard>

      {/* ── Tab switcher ─────────────────────────────────────────────── */}
      <div
        role="tablist"
        aria-label="Görünüm seçimi"
        className="mb-2 flex items-center gap-1 rounded-xl border border-border/60 bg-muted/40 p-1 w-fit"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "gantt"}
          aria-controls="panel-gantt"
          id="tab-gantt"
          tabIndex={activeTab === "gantt" ? 0 : -1}
          onClick={() => setActiveTab("gantt")}
          className={cn(
            "flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-all duration-200 motion-reduce:transition-none",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400",
            activeTab === "gantt"
              ? "bg-white dark:bg-card text-indigo-700 dark:text-indigo-300 shadow-sm ring-1 ring-border/60"
              : "text-muted-foreground hover:text-foreground hover:bg-white/60 dark:hover:bg-card/60",
          )}
        >
          <FolderKanban className="size-4 shrink-0" aria-hidden />
          Gantt Chart
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "personnel"}
          aria-controls="panel-personnel"
          id="tab-personnel"
          tabIndex={activeTab === "personnel" ? 0 : -1}
          onClick={() => setActiveTab("personnel")}
          className={cn(
            "flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-all duration-200 motion-reduce:transition-none",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400",
            activeTab === "personnel"
              ? "bg-white dark:bg-card text-indigo-700 dark:text-indigo-300 shadow-sm ring-1 ring-border/60"
              : "text-muted-foreground hover:text-foreground hover:bg-white/60 dark:hover:bg-card/60",
          )}
        >
          <Users className="size-4 shrink-0" aria-hidden />
          Kişi İstatistikleri
        </button>
      </div>

      {/* ── Gantt tab ────────────────────────────────────────────────── */}
      <div
        id="panel-gantt"
        role="tabpanel"
        aria-labelledby="tab-gantt"
        hidden={activeTab !== "gantt"}
      >
        <ProjectStatsPanel
          totalTasks={ganttStats.totalTasks}
          completedTasks={ganttStats.completedTasks}
          inProgressTasks={ganttStats.inProgressTasks}
          avgProgress={ganttStats.avgProgress}
          assigneeCount={ganttStats.assigneeCount}
        />
      </div>

      {/* ── Personnel tab ────────────────────────────────────────────── */}
      {activeTab === "personnel" && (
        <section
          id="panel-personnel"
          role="tabpanel"
          aria-labelledby="tab-personnel"
        >
          <PersonnelStatsView tasks={projectData} workCompanyId={workCompanyId} />
        </section>
      )}

      {/* ── Gantt container (kept mounted to preserve Syncfusion state) ─ */}
      <div
        style={{ height: "calc(100vh - 240px)", width: "100%", overflow: "hidden", display: activeTab === "gantt" ? undefined : "none" }}
        className="gantt-chart-container"
      >
        <GanttComponent
          key={projectId != null ? String(projectId) : "gantt"}
          id={GANTT_INSTANCE_ID}
          ref={ganttRef}
          // created={onGanttCreated}
          rowSelected={onRowSelected}
          expanded={onRowExpanded}
          dataBound={handleGanttDataBound}

          locale="en-US"
          height="100%"
          width="100%"
          actionBegin={actionBegin}
          actionComplete={actionComplete}
          allowFiltering={true}
          allowSorting={true}
          allowParentDependency={!isMyUserProjectsView}
          allowReordering={!isMyUserProjectsView}
          allowRowDragAndDrop={!isMyUserProjectsView}
          rowDrop={handleGanttRowDrop}
          allowResizing
          allowPdfExport={true}
          resources={resources}
          resourceFields={resourceFields}
          allowExcelExport={true}
          highlightWeekends={true}
          editSettings={editSettings}
          toolbar={toolbarOptions}
          toolbarClick={toolbarClick}
          dataSource={ganttDataSourceRef.current}
          taskFields={taskFields}
          taskType="FixedDuration"
          enableContextMenu={true}
          queryTaskbarInfo={handleTaskbarInfo}
          queryCellInfo={handleQueryCellInfo}
          rowDataBound={handleRowDataBound}
          tooltipSettings={{
            showTooltip: true,
            taskbar: "true",
          }}
          timelineSettings={{
            showTooltip: true,
            timelineUnitSize: 50,
            topTier: {
              unit: "Week",
              format: "MMM dd, yyyy",
            },
            bottomTier: {
              unit: "Day",
              format: "dd",
            },
          }}
          dateFormat="dd.MM.yyyy" // Add explicit date format
          splitterSettings={{ position: "48%" }}
          rowHeight={40}
          workWeek={["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]}
          selectionSettings={{ mode: "Row", type: "Multiple" }}
          durationUnit="Day"
          dayWorkingTime={[{ from: 9, to: 18 }]}
          contextMenuItems={contextMenuItems as ContextMenuItem[]}
          contextMenuClick={contextMenuClick}
          contextMenuOpen={contextMenuOpen}
          labelSettings={labelSettings}
        >
          <AddDialogFieldsDirective>
            <AddDialogFieldDirective type="General" headerText="Genel" fields={GANTT_GENERAL_DIALOG_FIELDS} />
            <AddDialogFieldDirective type="Custom" headerText="Alt Proje" fields={["subProjectId"]} />
            <AddDialogFieldDirective type="Dependency" headerText="Bağımlılık" />
            <AddDialogFieldDirective type="Resources" headerText="Kaynaklar" additionalParams={RESOURCES_ADDITIONAL_PARAMS} />
            <AddDialogFieldDirective type="Notes" headerText="Notlar" />
            <AddDialogFieldDirective type="Custom" headerText="Modüller" fields={["moduleIds"]} />
          </AddDialogFieldsDirective>
          <EditDialogFieldsDirective>
            <EditDialogFieldDirective type="General" headerText="Genel" fields={GANTT_GENERAL_DIALOG_FIELDS} />
            <EditDialogFieldDirective type="Custom" headerText="Alt Proje" fields={["subProjectId"]} />
            <EditDialogFieldDirective type="Dependency" headerText="Bağımlılık" />
            <EditDialogFieldDirective type="Resources" headerText="Kaynaklar" additionalParams={RESOURCES_ADDITIONAL_PARAMS} />
            <EditDialogFieldDirective type="Notes" headerText="Notlar" />
            <EditDialogFieldDirective type="Custom" headerText="Modüller" fields={["moduleIds"]} />
          </EditDialogFieldsDirective>
          <Inject
            services={[
              Toolbar,
              Edit,
              Selection,
              ContextMenu,
              Sort,
              Filter,
              Resize,
              Reorder,
              PdfExport,
              ExcelExport,
              DayMarkers,
              ColumnMenu,
              RowDD,
            ]}
          />
          <ColumnsDirective>
            {/* Expand oku + seviye girintisi bu sütunda çizilir (treeColumnIndex=0).
                55px'te alt seviyelerin oku girintiden dolayı kırpılıp görünmüyordu;
                3 seviye girinti + ok + numara için ~110px gerekir. */}
            <ColumnDirective field="TaskID" headerText="ID" width="110" />
            <ColumnDirective
              field="TaskName"
              headerText="Görev Adı"
              width="200"
              template={(props: any) => {
                const isSubProject = normalizeIsSubProjectFromRow(props);
                const name = (
                  <>
                    {isSubProject && (
                      <span className="gantt-subproject-badge" title="Alt proje">
                        Proje
                      </span>
                    )}
                    <span className="truncate" title={props.TaskName}>
                      {props.TaskName}
                    </span>
                  </>
                );
                if (!props.Notes || props.Notes.length === 0) {
                  return (
                    <div className="flex min-w-0 items-center gap-1" title={props.TaskName}>
                      {name}
                    </div>
                  );
                }
                return (
                  <div className="flex min-w-0 items-center gap-1">
                    <ShadcnTooltipProvider>
                      <ShadcnTooltip>
                        <ShadcnTooltipTrigger asChild>
                          <MessageSquare className="size-4 shrink-0 rounded bg-black p-0.5 text-white" />
                        </ShadcnTooltipTrigger>
                        <ShadcnTooltipContent className="flex flex-col gap-1">
                          <span className="text-xs font-bold">Notlar:</span>
                          <span className="text-xs">{props.Notes}</span>
                        </ShadcnTooltipContent>
                      </ShadcnTooltip>
                    </ShadcnTooltipProvider>
                    {name}
                  </div>
                );
              }}
            />
            <ColumnDirective
              field="subProjectId"
              headerText="Alt Proje"
              width="1"
              minWidth={1}
              maxWidth={1}
              showInColumnChooser={false}
              allowEditing={true}
              customAttributes={{ class: "gantt-subproject-hidden-col" }}
              edit={subProjectColumnEdit}
            />
            <ColumnDirective
              field="projectStatus"
              headerText="Durum"
              width="120"
              disableHtmlEncode={true}
              edit={projectStatusColumnEdit}
            />
            <ColumnDirective
              field="moduleIds"
              headerText="Modüller"
              width="180"
              edit={moduleIdsColumnEdit}
              template={(props: any) => {
                const ids = normalizeModuleIdsFromRow(props);
                if (ids.length === 0) return <span className="gantt-chip-empty">-</span>;
                const list = moduleDataRef.current as GanttModuleOption[];
                return (
                  <div className="gantt-chip-row">
                    {ids.map((id) => {
                      const name = resolveModuleDisplayName(list, id);
                      return (
                        <span
                          key={id}
                          className={getModuleChipClass(id || name)}
                          title={name}
                        >
                          {name}
                        </span>
                      );
                    })}
                  </div>
                );
              }}
            />
            <ColumnDirective
              field="resources"
              headerText="Atananlar"
              width="130"
              template={(props: any) => {
                const assignees = getAssigneeDisplayNames(props.resources);
                if (assignees.length === 0) return <>-</>;
                if (assignees.length === 1) {
                  return <div className="flex items-center">{assignees[0]}</div>;
                }
                return (
                  <div className="flex items-center gap-1.5">
                    {assignees[0]}
                    <ShadcnTooltipProvider>
                      <ShadcnTooltip>
                        <ShadcnTooltipTrigger asChild>
                          <div className="flex size-5 shrink-0 cursor-default items-center justify-center rounded-full border border-black bg-black text-xs text-white">
                            +{assignees.length - 1}
                          </div>
                        </ShadcnTooltipTrigger>
                        <ShadcnTooltipContent>
                          {assignees.slice(1).join(", ")}
                        </ShadcnTooltipContent>
                      </ShadcnTooltip>
                    </ShadcnTooltipProvider>
                  </div>
                );
              }}
            />

            <ColumnDirective
              field="StartDate"
              headerText="Başlangıç"
              width="150"
              format={formatOption}
              type="date"
              edit={{ params: { format: "dd.MM.yyyy" } }}
            />

            <ColumnDirective field="Duration" headerText="Süre (gün)" allowEditing={false} />
            <ColumnDirective
              field="EndDate"
              headerText="Bitiş"
              type="date"
              format={formatOption}
              edit={{ params: { format: "dd.MM.yyyy" } }}
            />
            <ColumnDirective field="Progress" headerText="İlerleme (%)" />
          </ColumnsDirective>
        </GanttComponent>
      </div>


      {/* Excel Export Dialog */}
      <ShadcnDialog open={excelDialogOpen} onOpenChange={(open) => !open && handleExcelDialogClose()}>
        <ShadcnDialogContent className="sm:max-w-md">
          <ShadcnDialogHeader>
            <ShadcnDialogTitle>Excel Dışa Aktarma Ayarları</ShadcnDialogTitle>
          </ShadcnDialogHeader>
          <div className="flex flex-col gap-3 py-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="excel-filename">Dosya Adı</Label>
              <Input
                id="excel-filename"
                value={excelSettings.fileName1}
                onChange={handleExcelSettingsChange("fileName1")}
              />
            </div>
          </div>
          <ShadcnDialogFooter>
            <Button variant="outline" onClick={handleExcelDialogClose}>
              İptal
            </Button>
            <Button onClick={handleExcelExport}>
              Excel Dışa Aktar
            </Button>
          </ShadcnDialogFooter>
        </ShadcnDialogContent>
      </ShadcnDialog>

      {/* PDF Export Dialog */}
      <ShadcnDialog open={pdfDialogOpen} onOpenChange={(open) => !open && handlePdfDialogClose()}>
        <ShadcnDialogContent className="sm:max-w-md">
          <ShadcnDialogHeader>
            <ShadcnDialogTitle>PDF Dışa Aktarma Ayarları</ShadcnDialogTitle>
          </ShadcnDialogHeader>
          <div className="flex flex-col gap-4 py-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="pdf-filename">Dosya Adı</Label>
              <Input
                id="pdf-filename"
                value={pdfSettings.fileName}
                onChange={handlePdfSettingsChange("fileName")}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="pdf-pagesize">Sayfa Boyutu</Label>
              <ShadcnSelect
                value={pdfSettings.pageSize}
                onValueChange={(val) =>
                  setPdfSettings((prev) => ({ ...prev, pageSize: val }))
                }
              >
                <ShadcnSelectTrigger id="pdf-pagesize" className="w-full">
                  <ShadcnSelectValue placeholder="Boyut seçin" />
                </ShadcnSelectTrigger>
                <ShadcnSelectContent
                  className="z-[10060]"
                  position="popper"
                  sideOffset={4}
                >
                  <ShadcnSelectItem value="A0">A0</ShadcnSelectItem>
                  <ShadcnSelectItem value="A4">A4</ShadcnSelectItem>
                </ShadcnSelectContent>
              </ShadcnSelect>
            </div>
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">Alt Bilgiyi Göster</span>
                <ShadcnSwitch
                  checked={pdfSettings.enableFooter}
                  onCheckedChange={(checked) =>
                    setPdfSettings((prev) => ({ ...prev, enableFooter: checked }))
                  }
                />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">Bağımlılık Çizgilerini Göster</span>
                <ShadcnSwitch
                  checked={pdfSettings.predecessorLines}
                  onCheckedChange={(checked) =>
                    setPdfSettings((prev) => ({ ...prev, predecessorLines: checked }))
                  }
                />
              </div>
            </div>
          </div>
          <ShadcnDialogFooter>
            <Button variant="outline" onClick={handlePdfDialogClose}>
              İptal
            </Button>
            <Button onClick={handleExportPDF}>
              PDF Dışa Aktar
            </Button>
          </ShadcnDialogFooter>
        </ShadcnDialogContent>
      </ShadcnDialog>

      {/* Child Batch Dialog */}
      <ShadcnDialog
        open={childBatchDialogOpen}
        onOpenChange={(open) => {
          if (!open) {
            setChildBatchDialogOpen(false);
            setChildBatchParentTaskData(null);
          }
        }}
      >
        <ShadcnDialogContent className="sm:max-w-xs">
          <ShadcnDialogHeader>
            <ShadcnDialogTitle>Alt görev ekle</ShadcnDialogTitle>
          </ShadcnDialogHeader>
          <div className="flex flex-col gap-4 py-2">
            <p className="text-sm text-muted-foreground leading-relaxed">
              Seçilen görevin altına kaç adet yeni görev oluşturulsun? (1–30)
            </p>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="child-batch-count">Adet</Label>
              <ShadcnSelect
                value={String(childBatchCount)}
                onValueChange={(val) => setChildBatchCount(Number(val))}
              >
                <ShadcnSelectTrigger id="child-batch-count" className="w-full">
                  <ShadcnSelectValue />
                </ShadcnSelectTrigger>
                <ShadcnSelectContent
                  className="z-[10060] max-h-60"
                  position="popper"
                  sideOffset={4}
                >
                  {Array.from({ length: 30 }, (_, i) => i + 1).map((n) => (
                    <ShadcnSelectItem key={n} value={String(n)}>
                      {n}
                    </ShadcnSelectItem>
                  ))}
                </ShadcnSelectContent>
              </ShadcnSelect>
            </div>
          </div>
          <ShadcnDialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setChildBatchDialogOpen(false);
                setChildBatchParentTaskData(null);
              }}
            >
              İptal
            </Button>
            <Button onClick={createMultipleChildTasks}>
              Oluştur
            </Button>
          </ShadcnDialogFooter>
        </ShadcnDialogContent>
      </ShadcnDialog>
    </DashboardLayout>
  );
}

export default ProjectChart;