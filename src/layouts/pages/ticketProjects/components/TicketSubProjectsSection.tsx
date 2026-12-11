import { useEffect, useMemo, useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";

import { ListModuleDto, ProjectSupportTypes, UserAppDto } from "api/generated";
import { Badge } from "components/ui/badge";
import { Button } from "components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "components/ui/table";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "components/ui/alert-dialog";
import { useAlert } from "layouts/pages/hooks/useAlert";
import { useBusy } from "layouts/pages/hooks/useBusy";
import {
  createTicketSubProject,
  deleteTicketSubProject,
  fetchTicketSubProjectsByProject,
  updateTicketSubProject,
  type TicketSubProjectDraftPayload,
  type TicketSubProjectDto,
} from "../api/ticketSubProjectsApi";
import TicketSubProjectDialog, {
  type TicketSubProjectFormValues,
} from "./TicketSubProjectDialog";
import {
  getProjectSupportTypeBadgeClass,
  getSubProjectSupportTypeLabel,
  isAllowedSubProjectSupportType,
  resolveSubProjectSupportType,
} from "../projectSupportTypeHelpers";
import { summarizeSubProjectEffort, type EffortSummary } from "../utils/effortDays";

type TicketSubProjectsSectionProps = {
  ticketProjectId?: string;
  modules: ListModuleDto[];
  projectUsers: UserAppDto[];
  projectSupportType?: ProjectSupportTypes | null;
  onDraftChange?: (items: TicketSubProjectDraftPayload[]) => void;
  onEffortSummaryChange?: (summary: EffortSummary) => void;
};

const toNullableDate = (value?: string | null): string | null => {
  if (!value) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
};

const toDraftPayload = (item: TicketSubProjectDto): TicketSubProjectDraftPayload => ({
  name: item.name,
  userIds: item.userIds,
  moduleIds: item.moduleIds,
  effortDuration: item.effortDuration,
  projectSubSupportType: item.projectSubSupportType,
  hasVesaconsUsers: Boolean(item.hasVesaconsUsers),
  beginDate: toNullableDate(item.beginDate),
  endDate: toNullableDate(item.endDate),
  isActive: item.isActive !== false,
  isCompleted: Boolean(item.isCompleted),
});

const formatDateLabel = (value?: string | null): string => {
  const dateValue = toNullableDate(value);
  if (!dateValue) return "-";
  const parsed = new Date(dateValue);
  if (Number.isNaN(parsed.getTime())) {
    return dateValue.length >= 10 ? dateValue.slice(0, 10) : dateValue;
  }
  return parsed.toLocaleDateString("tr-TR");
};

const TicketSubProjectsSection = ({
  ticketProjectId,
  modules,
  projectUsers,
  projectSupportType,
  onDraftChange,
  onEffortSummaryChange,
}: TicketSubProjectsSectionProps) => {
  const dispatchAlert = useAlert();
  const dispatchBusy = useBusy();
  const isDraftMode = !ticketProjectId;

  const [items, setItems] = useState<TicketSubProjectDto[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<TicketSubProjectDto | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TicketSubProjectDto | null>(null);

  const defaultSupportType = resolveSubProjectSupportType(projectSupportType);

  const handleFetchItems = async () => {
    if (!ticketProjectId) return;
    try {
      dispatchBusy({ isBusy: true });
      const data = await fetchTicketSubProjectsByProject(ticketProjectId);
      setItems(data.filter((item) => isAllowedSubProjectSupportType(item.projectSubSupportType)));
    } catch {
      dispatchAlert({ message: "Alt projeler getirilirken hata oluştu.", type: "Error" });
    } finally {
      dispatchBusy({ isBusy: false });
    }
  };

  useEffect(() => {
    if (!ticketProjectId) {
      return;
    }
    handleFetchItems();
  }, [ticketProjectId]);

  useEffect(() => {
    if (!isDraftMode) return;
    onDraftChange?.(items.map(toDraftPayload));
  }, [items, isDraftMode, onDraftChange]);

  const buildLocalItem = (values: TicketSubProjectFormValues, existingId?: string): TicketSubProjectDto => ({
    id: existingId ?? `draft-${Date.now()}`,
    ticketProjectId: ticketProjectId ?? "",
    name: values.name,
    userIds: values.userIds,
    users: values.users,
    moduleIds: values.moduleIds,
    modules: modules.filter((mod) => Boolean(mod.id) && values.moduleIds.includes(mod.id as string)),
    effortDuration: values.effortDuration,
    projectSubSupportType: resolveSubProjectSupportType(values.projectSubSupportType),
    hasVesaconsUsers: Boolean(values.hasVesaconsUsers),
    beginDate: toNullableDate(values.beginDate),
    endDate: toNullableDate(values.endDate),
    isActive: values.isActive !== false,
    isCompleted: Boolean(values.isCompleted),
  });

  const handleOpenCreate = () => {
    setEditingItem(null);
    setModalOpen(true);
  };

  const handleOpenEdit = (item: TicketSubProjectDto) => {
    setEditingItem(item);
    setModalOpen(true);
  };

  const handleSubmit = async (values: TicketSubProjectFormValues) => {
    if (isDraftMode) {
      setItems((prev) => {
        if (editingItem?.id) {
          return prev.map((item) =>
            item.id === editingItem.id ? buildLocalItem(values, editingItem.id) : item,
          );
        }
        return [...prev, buildLocalItem(values)];
      });
      dispatchAlert({
        message: editingItem ? "Alt proje güncellendi." : "Alt proje eklendi.",
        type: "Success",
      });
      return;
    }

    const payload = {
      ticketProjectId,
      name: values.name,
      userIds: values.userIds,
      moduleIds: values.moduleIds,
      effortDuration: values.effortDuration,
      projectSubSupportType: resolveSubProjectSupportType(values.projectSubSupportType),
      hasVesaconsUsers: Boolean(values.hasVesaconsUsers),
      beginDate: toNullableDate(values.beginDate),
      endDate: toNullableDate(values.endDate),
      isActive: values.isActive !== false,
      isCompleted: Boolean(values.isCompleted),
    };

    try {
      dispatchBusy({ isBusy: true });
      if (editingItem?.id) {
        await updateTicketSubProject(editingItem.id, payload);
        dispatchAlert({ message: "Alt proje güncellendi.", type: "Success" });
      } else {
        await createTicketSubProject(payload);
        dispatchAlert({ message: "Alt proje eklendi.", type: "Success" });
      }
      await handleFetchItems();
    } catch {
      dispatchAlert({
        message: editingItem ? "Alt proje güncellenirken hata oluştu." : "Alt proje eklenirken hata oluştu.",
        type: "Error",
      });
      throw new Error("save-failed");
    } finally {
      dispatchBusy({ isBusy: false });
    }
  };

  const visibleItems = useMemo(
    () => items.filter((item) => isAllowedSubProjectSupportType(item.projectSubSupportType)),
    [items],
  );

  const effortSummary = useMemo(
    () => summarizeSubProjectEffort(visibleItems),
    [visibleItems],
  );

  const totalEffort = effortSummary.totalDays;

  useEffect(() => {
    onEffortSummaryChange?.(effortSummary);
  }, [effortSummary, onEffortSummaryChange]);

  const formatEffort = (value: number | null | undefined) => {
    if (value == null || Number.isNaN(Number(value))) return "-";
    return `${Number(value).toLocaleString("tr-TR", {
      maximumFractionDigits: 2,
    })} gün`;
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget?.id) return;

    if (isDraftMode) {
      setItems((prev) => prev.filter((item) => item.id !== deleteTarget.id));
      setDeleteTarget(null);
      dispatchAlert({ message: "Alt proje silindi.", type: "Success" });
      return;
    }

    try {
      dispatchBusy({ isBusy: true });
      await deleteTicketSubProject(deleteTarget.id);
      dispatchAlert({ message: "Alt proje silindi.", type: "Success" });
      setDeleteTarget(null);
      await handleFetchItems();
    } catch {
      dispatchAlert({ message: "Alt proje silinirken hata oluştu.", type: "Error" });
    } finally {
      dispatchBusy({ isBusy: false });
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="text-sm font-medium leading-none">Alt Projeler</span>
          <span className="text-xs text-muted-foreground" aria-live="polite">
            Toplam efor: {formatEffort(totalEffort)}
          </span>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleOpenCreate}
          aria-label="Alt proje ekle"
        >
          <Plus className="size-4" />
          Ekle
        </Button>
      </div>

      <div className="rounded-lg border border-input">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Ad</TableHead>
              <TableHead>Tip</TableHead>
              <TableHead>Başlangıç</TableHead>
              <TableHead>Bitiş</TableHead>
              <TableHead>Durum</TableHead>
              <TableHead>Çalışanlar</TableHead>
              <TableHead>Modüller</TableHead>
              <TableHead>Vesacons görsün</TableHead>
              <TableHead className="text-right">Efor (gün)</TableHead>
              <TableHead className="w-20 text-right">İşlem</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visibleItems.length === 0 ? (
              <TableRow>
                <TableCell colSpan={10} className="h-16 text-center text-muted-foreground">
                  Henüz alt proje yok.
                </TableCell>
              </TableRow>
            ) : (
              visibleItems.map((item) => {
                const employeeNames = (item.users ?? [])
                  .map((user) => `${user.firstName ?? ""} ${user.lastName ?? ""}`.trim())
                  .filter(Boolean)
                  .join(", ");
                const moduleNames = (item.modules ?? [])
                  .map((mod) => mod.name)
                  .filter(Boolean)
                  .join(", ");

                return (
                  <TableRow key={item.id}>
                    <TableCell className="max-w-40 whitespace-normal font-medium">
                      {item.name}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="outline"
                        className={getProjectSupportTypeBadgeClass(item.projectSubSupportType)}
                      >
                        {getSubProjectSupportTypeLabel(item.projectSubSupportType)}
                      </Badge>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-muted-foreground">
                      {formatDateLabel(item.beginDate)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-muted-foreground">
                      {formatDateLabel(item.endDate)}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        <Badge variant={item.isActive !== false ? "default" : "secondary"}>
                          {item.isActive !== false ? "Aktif" : "Pasif"}
                        </Badge>
                        {item.isCompleted && (
                          <Badge variant="outline">Tamamlandı</Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="max-w-48 whitespace-normal text-muted-foreground">
                      {employeeNames || "-"}
                    </TableCell>
                    <TableCell className="max-w-40 whitespace-normal text-muted-foreground">
                      {moduleNames || "-"}
                    </TableCell>
                    <TableCell className="whitespace-normal text-muted-foreground">
                      {item.hasVesaconsUsers ? "Evet" : "Hayır"}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatEffort(item.effortDuration)}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`${item.name} düzenle`}
                          onClick={() => handleOpenEdit(item)}
                        >
                          <Pencil className="size-4" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`${item.name} sil`}
                          onClick={() => setDeleteTarget(item)}
                        >
                          <Trash2 className="size-4 text-destructive" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
          {visibleItems.length > 0 && (
            <TableFooter>
              <TableRow>
                <TableCell colSpan={8} className="font-medium">
                  Toplam
                </TableCell>
                <TableCell className="text-right tabular-nums font-medium">
                  {formatEffort(totalEffort)}
                </TableCell>
                <TableCell />
              </TableRow>
            </TableFooter>
          )}
        </Table>
      </div>

      <TicketSubProjectDialog
        open={modalOpen}
        onOpenChange={(open) => {
          setModalOpen(open);
          if (!open) setEditingItem(null);
        }}
        editingItem={editingItem}
        modules={modules}
        projectUsers={projectUsers}
        defaultSupportType={defaultSupportType}
        onSubmit={handleSubmit}
      />

      <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Alt proje silinsin mi?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget
                ? `"${deleteTarget.name}" alt projesi kalıcı olarak silinecek.`
                : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel type="button">İptal</AlertDialogCancel>
            <AlertDialogAction type="button" onClick={handleConfirmDelete}>
              Sil
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default TicketSubProjectsSection;
