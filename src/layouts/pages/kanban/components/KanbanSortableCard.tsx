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
        "cursor-grab rounded-xl active:cursor-grabbing",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5b6fd6]/35",
        !isAnyDragging && "transition-transform hover:-translate-y-0.5",
        isDragging ? "pointer-events-none scale-[0.98] opacity-40" : "opacity-100"
      )}
    >
      <KanbanCard data={card} />
    </div>
  );
};

export default KanbanSortableCard;
