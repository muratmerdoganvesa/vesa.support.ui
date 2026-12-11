import { useMemo, useState } from "react";
import { useDroppable } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { InboxIcon, Plus } from "lucide-react";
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
  onAddCard?: () => void;
}

const COLUMN_DOT: Record<string, string> = {
  Backlog: "bg-sky-500",
  Realization: "bg-indigo-500",
  UAT: "bg-violet-500",
  Preparation: "bg-amber-500",
  Done: "bg-emerald-500",
};

const PREVIEW_LIMIT = 6;

const KanbanColumn = ({
  id,
  title,
  cards,
  onCardClick,
  isAnyDragging = false,
  onAddCard,
}: KanbanColumnProps) => {
  const [showAll, setShowAll] = useState(false);
  const { setNodeRef, isOver } = useDroppable({ id });

  const statusKey = id.replace(/^col__/, "");
  const dot = COLUMN_DOT[statusKey] ?? "bg-slate-400";
  const cardIds = cards.map((c) => c.Id);
  const visibleCards = useMemo(
    () => (showAll ? cards : cards.slice(0, PREVIEW_LIMIT)),
    [cards, showAll]
  );
  const hiddenCount = Math.max(0, cards.length - PREVIEW_LIMIT);

  return (
    <div
      ref={setNodeRef}
      className={cn(
        "flex w-full min-w-[220px] flex-col overflow-hidden rounded-2xl bg-[#eef1f5]/90 transition-colors",
        isOver && "bg-[#e4e9f2] ring-2 ring-[#5b6fd6]/25"
      )}
    >
      <div className="flex items-center gap-2 px-3.5 pb-2 pt-3.5">
        <span className={cn("h-2 w-2 shrink-0 rounded-full", dot)} aria-hidden />
        <h3 className="truncate text-[13px] font-semibold tracking-tight text-slate-800">
          {title}
          <span className="ml-1.5 font-semibold text-slate-500">({cards.length})</span>
        </h3>
        {onAddCard && (
          <button
            type="button"
            onClick={onAddCard}
            className="ml-auto flex h-6 w-6 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-white/70 hover:text-slate-700"
            aria-label={`${title} kolonuna görev ekle`}
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      <div className="flex min-h-[80px] flex-1 flex-col gap-2.5 px-2.5 pb-2.5">
        <SortableContext items={cardIds} strategy={verticalListSortingStrategy}>
          {visibleCards.map((card) => (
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
              "flex min-h-[72px] flex-1 flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed transition-colors",
              isOver
                ? "border-[#5b6fd6]/40 bg-white/60"
                : "border-slate-300/70 bg-white/30"
            )}
          >
            <InboxIcon className={cn("h-4 w-4", isOver ? "text-[#5b6fd6]" : "text-slate-300")} />
            <span className={cn("text-[11px] font-medium", isOver ? "text-[#5b6fd6]" : "text-slate-400")}>
              {isOver ? "Buraya bırak" : "Kart yok"}
            </span>
          </div>
        )}

        {hiddenCount > 0 && (
          <button
            type="button"
            onClick={() => setShowAll((v) => !v)}
            className="px-1 py-1.5 text-left text-[12px] font-medium text-slate-500 transition-colors hover:text-slate-800"
          >
            {showAll ? "Daha az göster" : `Tümünü göster (${hiddenCount})`}
          </button>
        )}
      </div>
    </div>
  );
};

export default KanbanColumn;
