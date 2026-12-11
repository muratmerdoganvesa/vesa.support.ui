import { useState } from "react";
import { useDroppable } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { ChevronDown, ChevronRight, InboxIcon } from "lucide-react";
import { KanbanTasksListDtoFixed } from "../utils/fetchKanbanData";
import KanbanSortableCard from "./KanbanSortableCard";
import { cn } from "lib/utils";

interface KanbanColumnProps {
  id: string;
  title: string;
  cards: KanbanTasksListDtoFixed[];
  allowToggle?: boolean;
  defaultExpanded?: boolean;
  onCardClick: (card: KanbanTasksListDtoFixed) => void;
  isAnyDragging?: boolean;
}

const COLUMN_COLORS: Record<string, { header: string; badge: string; dot: string }> = {
  Backlog:     { header: "border-t-slate-400",   badge: "bg-slate-100 text-slate-600",   dot: "bg-slate-400"   },
  Realization: { header: "border-t-blue-500",    badge: "bg-blue-50 text-blue-700",      dot: "bg-blue-500"    },
  UAT:         { header: "border-t-violet-500",  badge: "bg-violet-50 text-violet-700",  dot: "bg-violet-500"  },
  Preparation: { header: "border-t-amber-500",   badge: "bg-amber-50 text-amber-700",    dot: "bg-amber-500"   },
  Done:        { header: "border-t-emerald-500", badge: "bg-emerald-50 text-emerald-700",dot: "bg-emerald-500" },
};

const KanbanColumn = ({
  id,
  title,
  cards,
  allowToggle = false,
  defaultExpanded = true,
  onCardClick,
  isAnyDragging = false,
}: KanbanColumnProps) => {
  const [isExpanded, setIsExpanded] = useState(defaultExpanded);

  const { setNodeRef, isOver } = useDroppable({ id });

  const color = COLUMN_COLORS[id.replace(/^col__/, "")] ?? {
    header: "border-t-slate-300",
    badge: "bg-slate-100 text-slate-600",
    dot: "bg-slate-400",
  };

  const cardIds = cards.map((c) => c.Id);

  return (
    <div
      ref={setNodeRef}
      className={cn(
        "flex w-full min-w-[220px] flex-col overflow-hidden rounded-2xl border transition-all duration-200",
        "border-t-[3px]",
        color.header,
        isExpanded
          ? "border-slate-200/80 bg-white/70 shadow-sm shadow-slate-200/50 backdrop-blur-sm"
          : "border-slate-200/50 bg-transparent shadow-none",
        isOver && "border-[rgba(62,93,143,0.35)] bg-[rgba(62,93,143,0.06)] shadow-[0_8px_24px_rgba(62,93,143,0.12)]"
      )}
    >
      {/* Column header */}
      <div className={cn(
        "flex items-center justify-between bg-white/80 px-3.5 py-3",
        isExpanded ? "border-b border-slate-200/70" : ""
      )}>
        <div className="flex min-w-0 items-center gap-2">
          <span className={cn("h-2 w-2 shrink-0 rounded-full", color.dot)} />
          <h3 className="truncate text-sm font-semibold tracking-tight text-slate-700">{title}</h3>
          <span
            className={cn(
              "inline-flex h-5 min-w-[20px] items-center justify-center rounded-full px-1.5 text-[11px] font-bold",
              color.badge
            )}
          >
            {cards.length}
          </span>
        </div>
        {allowToggle && (
          <button
            type="button"
            onClick={() => setIsExpanded((v) => !v)}
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-200 hover:text-slate-600"
            aria-label={isExpanded ? "Kolonu daralt" : "Kolonu genişlet"}
          >
            {isExpanded ? (
              <ChevronDown className="h-3.5 w-3.5" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5" />
            )}
          </button>
        )}
      </div>

      {/* Cards drop zone */}
      {isExpanded && (
        <div
          className={cn(
            "flex min-h-[80px] flex-1 flex-col gap-2.5 bg-slate-50/80 p-2.5 transition-colors duration-150",
            isOver && "bg-[rgba(62,93,143,0.05)]"
          )}
        >
          <SortableContext items={cardIds} strategy={verticalListSortingStrategy}>
            {cards.map((card) => (
              <KanbanSortableCard
                key={card.Id}
                card={card}
                onCardClick={onCardClick}
                isAnyDragging={isAnyDragging}
              />
            ))}
          </SortableContext>

          {cards.length === 0 && (
            <div
              className={cn(
                "flex min-h-[72px] flex-1 flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed transition-colors duration-150",
                isOver
                  ? "border-[rgba(62,93,143,0.35)] bg-[rgba(62,93,143,0.08)]"
                  : "border-slate-200/80 bg-slate-50/40"
              )}
            >
              <InboxIcon className={cn("w-4 h-4", isOver ? "text-[#6b86b0]" : "text-slate-300")} />
              <span className={cn("text-[11px] font-medium", isOver ? "text-[rgba(62,93,143,0.08)]0" : "text-slate-400")}>
                {isOver ? "Buraya bırak" : "Kart yok"}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default KanbanColumn;
