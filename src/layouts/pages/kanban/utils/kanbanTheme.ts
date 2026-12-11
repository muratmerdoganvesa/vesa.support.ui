/** Kurumsal vurgu — efor yönetimi ile aynı aile */
export const KANBAN_BRAND = {
  primary: "#3e5d8f",
  primaryHover: "#324d7a",
  soft: "rgba(62, 93, 143, 0.08)",
  softStrong: "rgba(62, 93, 143, 0.14)",
  ring: "rgba(62, 93, 143, 0.18)",
  border: "rgba(62, 93, 143, 0.22)",
} as const;

export const kanbanActiveFilterClass =
  "bg-[rgba(62,93,143,0.08)] text-[#3e5d8f] font-semibold ring-1 ring-inset ring-[rgba(62,93,143,0.14)]";

export const kanbanActiveCountClass =
  "bg-[rgba(62,93,143,0.12)] text-[#3e5d8f]";

export const kanbanIdleFilterClass =
  "text-slate-600 hover:bg-slate-50/90";

export const kanbanIdleCountClass =
  "bg-slate-100 text-slate-400";
