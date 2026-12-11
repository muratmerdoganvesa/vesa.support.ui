import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { KanbanTasksListDtoFixed } from "../utils/fetchKanbanData";
import KanbanCard from "./KanbanCard";
import { cn } from "lib/utils";

interface KanbanSortableCardProps {
  card: KanbanTasksListDtoFixed;
  onCardClick: (card: KanbanTasksListDtoFixed) => void;
  isAnyDragging?: boolean;
}

const KanbanSortableCard = ({ card, onCardClick, isAnyDragging = false }: KanbanSortableCardProps) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: card.Id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      onClick={() => onCardClick(card)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") onCardClick(card);
      }}
      tabIndex={0}
      aria-label={`Görev: ${card.Summary}`}
      className={cn(
        "my-0.5 overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-sm shadow-slate-200/40",
        "cursor-grab active:cursor-grabbing transition-all duration-200",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgba(62,93,143,0.35)]",
        // Disable hover effects while any card is being dragged to prevent stuck styles
        !isAnyDragging && "hover:-translate-y-0.5 hover:border-[rgba(62,93,143,0.28)] hover:shadow-md hover:shadow-slate-200/70",
        isDragging ? "pointer-events-none scale-[0.98] opacity-40 shadow-none" : "opacity-100",
      )}
    >
      <KanbanCard data={card} />
    </div>
  );
};

export default KanbanSortableCard;
