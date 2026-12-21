import { useCallback, useEffect, useState } from "react";
import { MapPin, Pencil, Plus, Trash2 } from "lucide-react";

import { Button } from "components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "components/ui/dialog";
import { Input } from "components/ui/input";
import { Label } from "components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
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
import { AppAlertType, useAlert } from "layouts/pages/hooks/useAlert";
import { useBusy } from "layouts/pages/hooks/useBusy";
import {
  createWorkCompanyLocation,
  deleteWorkCompanyLocation,
  fetchWorkCompanyLocationsByCompany,
  updateWorkCompanyLocation,
  type WorkCompanyLocationDto,
} from "../api/workCompanyLocationApi";

type WorkCompanyLocationsSectionProps = {
  workCompanyId?: string;
};

const WorkCompanyLocationsSection = ({
  workCompanyId,
}: WorkCompanyLocationsSectionProps) => {
  const dispatchAlert = useAlert();
  const dispatchBusy = useBusy();

  const [items, setItems] = useState<WorkCompanyLocationDto[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<WorkCompanyLocationDto | null>(null);
  const [locationName, setLocationName] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<WorkCompanyLocationDto | null>(null);

  const canManage = Boolean(workCompanyId);

  const handleFetchItems = useCallback(async () => {
    if (!workCompanyId) {
      setItems([]);
      return;
    }

    try {
      dispatchBusy({ isBusy: true });
      const data = await fetchWorkCompanyLocationsByCompany(workCompanyId);
      setItems(data);
    } catch {
      dispatchAlert({
        message: "Lokasyonlar getirilirken hata oluştu.",
        type: AppAlertType.Error,
      });
    } finally {
      dispatchBusy({ isBusy: false });
    }
  }, [dispatchAlert, dispatchBusy, workCompanyId]);

  useEffect(() => {
    handleFetchItems();
  }, [handleFetchItems]);

  const handleOpenCreate = () => {
    if (!canManage) {
      dispatchAlert({
        message: "Lokasyon eklemek için önce şirketi kaydedin.",
        type: AppAlertType.Warning,
      });
      return;
    }
    setEditingItem(null);
    setLocationName("");
    setModalOpen(true);
  };

  const handleOpenEdit = (item: WorkCompanyLocationDto) => {
    setEditingItem(item);
    setLocationName(item.locationName);
    setModalOpen(true);
  };

  const handleCloseModal = (open: boolean) => {
    setModalOpen(open);
    if (!open) {
      setEditingItem(null);
      setLocationName("");
    }
  };

  const handleSubmit = async () => {
    if (!workCompanyId) return;

    const trimmedName = locationName.trim();
    if (!trimmedName) {
      dispatchAlert({
        message: "Lokasyon adı boş bırakılamaz.",
        type: AppAlertType.Warning,
      });
      return;
    }

    try {
      dispatchBusy({ isBusy: true });
      if (editingItem?.id) {
        await updateWorkCompanyLocation({
          id: editingItem.id,
          workCompanyId,
          locationName: trimmedName,
        });
        dispatchAlert({
          message: "Lokasyon güncellendi.",
          type: AppAlertType.Success,
        });
      } else {
        await createWorkCompanyLocation({
          workCompanyId,
          locationName: trimmedName,
        });
        dispatchAlert({
          message: "Lokasyon eklendi.",
          type: AppAlertType.Success,
        });
      }
      handleCloseModal(false);
      await handleFetchItems();
    } catch {
      dispatchAlert({
        message: editingItem ? "Lokasyon güncellenemedi." : "Lokasyon eklenemedi.",
        type: AppAlertType.Error,
      });
    } finally {
      dispatchBusy({ isBusy: false });
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget?.id) return;

    try {
      dispatchBusy({ isBusy: true });
      await deleteWorkCompanyLocation(deleteTarget.id);
      dispatchAlert({
        message: "Lokasyon silindi.",
        type: AppAlertType.Success,
      });
      setDeleteTarget(null);
      await handleFetchItems();
    } catch (error: unknown) {
      const apiMessage =
        (error as { response?: { data?: { errors?: string[] | string; message?: string } } })
          ?.response?.data;
      const message =
        (Array.isArray(apiMessage?.errors) ? apiMessage.errors[0] : apiMessage?.errors) ||
        apiMessage?.message ||
        "Lokasyon silinemedi. Bağlı kayıtlar olabilir.";
      dispatchAlert({
        message: String(message),
        type: AppAlertType.Error,
      });
    } finally {
      dispatchBusy({ isBusy: false });
    }
  };

  return (
    <div className="space-y-3 border-t border-border/60 pt-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-2">
          <MapPin className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
          <div className="flex min-w-0 flex-col gap-0.5">
            <h2 className="text-sm font-medium leading-none">Şirkete Ait Lokasyonlar</h2>
            <p className="text-xs text-muted-foreground">
              {canManage
                ? "Bu şirkete bağlı lokasyonları yönetin."
                : "Lokasyon eklemek için önce şirketi kaydedin."}
            </p>
          </div>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="gap-2"
          onClick={handleOpenCreate}
          disabled={!canManage}
          aria-label="Yeni lokasyon ekle"
        >
          <Plus className="size-4" aria-hidden />
          Yeni Lokasyon Ekle
        </Button>
      </div>

      <div className="rounded-lg border border-input">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Lokasyon Adı</TableHead>
              <TableHead className="w-28 text-right">İşlem</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {!canManage ? (
              <TableRow>
                <TableCell colSpan={2} className="h-16 text-center text-muted-foreground">
                  Şirket kaydedildikten sonra lokasyon tanımlanabilir.
                </TableCell>
              </TableRow>
            ) : items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={2} className="h-16 text-center text-muted-foreground">
                  Henüz lokasyon yok.
                </TableCell>
              </TableRow>
            ) : (
              items.map((item) => (
                <TableRow key={item.id}>
                  <TableCell className="max-w-md whitespace-normal font-medium">
                    {item.locationName}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`${item.locationName} düzenle`}
                        onClick={() => handleOpenEdit(item)}
                      >
                        <Pencil className="size-4" aria-hidden />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`${item.locationName} sil`}
                        onClick={() => setDeleteTarget(item)}
                      >
                        <Trash2 className="size-4 text-destructive" aria-hidden />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <Dialog open={modalOpen} onOpenChange={handleCloseModal}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editingItem ? "Lokasyon Düzenle" : "Yeni Lokasyon Ekle"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label htmlFor="work-company-location-name">Lokasyon Adı</Label>
            <Input
              id="work-company-location-name"
              value={locationName}
              onChange={(e) => setLocationName(e.target.value)}
              className="h-9 text-sm"
              autoComplete="off"
              aria-label="Lokasyon adı"
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleSubmit();
                }
              }}
            />
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => handleCloseModal(false)}
            >
              İptal
            </Button>
            <Button type="button" onClick={handleSubmit}>
              {editingItem ? "Güncelle" : "Ekle"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Lokasyon silinsin mi?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget
                ? `"${deleteTarget.locationName}" lokasyonu silinecek. Başka kayıtlara bağlıysa işlem engellenir.`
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

export default WorkCompanyLocationsSection;
