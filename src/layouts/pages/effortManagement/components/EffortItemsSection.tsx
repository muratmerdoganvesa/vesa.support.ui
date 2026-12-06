import { Timer } from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "components/ui/table";
import { EffortEmptyState, EffortSectionCard, formatDateTime, formatHours, formatManDays } from "../shared";
import type { TicketEffortManagementEffortsDto } from "../types";

type EffortItemsSectionProps = {
  efforts: TicketEffortManagementEffortsDto | null;
  canViewActualHours: boolean;
  isReturned: boolean;
};

const headClass = "px-4 py-2.5 text-xs font-semibold text-slate-500";

const EffortItemsSection = ({ efforts, canViewActualHours, isReturned }: EffortItemsSectionProps) => {
  const items = efforts?.items ?? [];
  const title = canViewActualHours ? "Efor kalemleri" : "Yapılacak işler";

  if (isReturned) {
    return (
      <EffortSectionCard title={title}>
        <p className="px-5 py-10 text-center text-sm text-slate-500">
          Efor düzeltme için departmana geri gönderildi. Kalemler departman tekrar gönderdiğinde burada listelenir.
        </p>
      </EffortSectionCard>
    );
  }

  if (items.length === 0) {
    return (
      <EffortSectionCard title={title}>
        <EffortEmptyState icon={<Timer className="h-5 w-5" aria-hidden />} title="Bu talebe bağlı efor kaydı yok" />
      </EffortSectionCard>
    );
  }

  return (
    <EffortSectionCard
      title={title}
      description={
        canViewActualHours
          ? "Fiili saat iç kullanım içindir; müşteriye yalnızca fatura saatinden hesaplanan adam gün gösterilir."
          : "Adam gün, fatura saatinden hesaplanır (1 adam gün = 8 saat)."
      }
      bodyClassName="p-0"
    >
      <ul className="m-0 flex list-none flex-col divide-y divide-slate-100 p-0 md:hidden">
        {items.map((effort) => (
          <li key={effort.id} className="flex flex-col gap-2 px-4 py-3">
            <div className="flex items-start justify-between gap-3">
              <p className="whitespace-pre-wrap break-words text-sm text-slate-800">{effort.description || "—"}</p>
              <span className="shrink-0 text-sm font-semibold tabular-nums text-slate-900">
                {formatManDays(effort.invoiceHours)} gün
              </span>
            </div>
            {canViewActualHours && (
              <p className="text-xs text-slate-500">
                {effort.userAppName || "—"}
                {effort.userDepartmentName ? ` · ${effort.userDepartmentName}` : ""} · Fiili{" "}
                {formatHours(effort.effortHours)} · Fatura {formatHours(effort.invoiceHours)}
              </p>
            )}
          </li>
        ))}
      </ul>

      <div className="hidden overflow-x-auto md:block">
        <Table>
          <TableHeader>
            <TableRow className="border-slate-100 bg-slate-50/70 hover:bg-slate-50/70">
              <TableHead className={headClass}>Yapılacak iş</TableHead>
              {canViewActualHours && <TableHead className={headClass}>Personel</TableHead>}
              {canViewActualHours && <TableHead className={headClass}>Onaylayan</TableHead>}
              {canViewActualHours && <TableHead className={`${headClass} text-right`}>Fiili saat</TableHead>}
              {canViewActualHours && <TableHead className={`${headClass} text-right`}>Fatura saati</TableHead>}
              <TableHead className={`${headClass} text-right`}>Adam gün</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((effort) => (
              <TableRow key={effort.id} className="border-slate-100 hover:bg-[#3e5d8f]/[0.02]">
                <TableCell className="min-w-[260px] whitespace-normal px-4 py-3 align-top">
                  <p className="max-h-40 overflow-y-auto whitespace-pre-wrap break-words text-sm text-slate-700">
                    {effort.description || "—"}
                  </p>
                  <p className="mt-1 text-xs text-slate-400">{formatDateTime(effort.createdDate)}</p>
                </TableCell>
                {canViewActualHours && (
                  <TableCell className="whitespace-normal px-4 py-3 align-top">
                    <p className="text-sm font-medium text-slate-800">{effort.userAppName || "—"}</p>
                    <p className="text-xs text-slate-500">
                      {[effort.userTitle, effort.userDepartmentName].filter(Boolean).join(" · ") || "—"}
                    </p>
                  </TableCell>
                )}
                {canViewActualHours && (
                  <TableCell className="whitespace-normal px-4 py-3 align-top text-sm text-slate-600">
                    {effort.approvedByUserName || "—"}
                  </TableCell>
                )}
                {canViewActualHours && (
                  <TableCell className="px-4 py-3 text-right align-top text-sm tabular-nums text-slate-600">
                    {formatHours(effort.effortHours)}
                  </TableCell>
                )}
                {canViewActualHours && (
                  <TableCell className="px-4 py-3 text-right align-top text-sm tabular-nums text-slate-600">
                    {formatHours(effort.invoiceHours)}
                  </TableCell>
                )}
                <TableCell className="px-4 py-3 text-right align-top text-sm font-semibold tabular-nums text-slate-900">
                  {formatManDays(effort.invoiceHours)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </EffortSectionCard>
  );
};

export default EffortItemsSection;
