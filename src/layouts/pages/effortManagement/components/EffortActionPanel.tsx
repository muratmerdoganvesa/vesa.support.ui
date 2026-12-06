import { useState, type ReactNode } from "react";
import {
  BadgeCheck,
  CheckCircle2,
  Clock3,
  Copy,
  Download,
  Loader2,
  Mail,
  RotateCcw,
  Send,
  UserCheck,
  XCircle,
} from "lucide-react";
import { Button } from "components/ui/button";
import { Textarea } from "components/ui/textarea";
import { cn } from "lib/utils";
import {
  effortPrimaryButtonClass,
  effortSecondaryButtonClass,
  formatDateTime,
  isEffortReturned,
} from "../shared";
import { TicketEffortStatus } from "../types";
import type { TicketEffortManagementDetailDto } from "../types";

export type EffortPanelAction = "approve" | "reject" | "return" | "manager-approve";

type ManagerChoice = "mail" | "self-approve" | "return";
type CustomerDecision = "approve" | "reject";

type EffortActionPanelProps = {
  detail: TicketEffortManagementDetailDto;
  claiming: boolean;
  copyingTemplate: boolean;
  markingMailRequested: boolean;
  onClaim: () => void;
  onCopyTemplate: () => Promise<boolean>;
  onMarkMailRequested: () => void;
  onRequestAction: (action: EffortPanelAction, note: string) => void;
  onDownloadReport: () => void;
};

type ChoiceOption<T extends string> = {
  value: T;
  title: string;
  description: string;
  icon: ReactNode;
  tone?: "default" | "danger";
};

const ChoiceGroup = <T extends string>({
  label,
  options,
  value,
  onChange,
  columns = 1,
}: {
  label: string;
  options: ChoiceOption<T>[];
  value: T;
  onChange: (value: T) => void;
  columns?: 1 | 2;
}) => (
  <div role="radiogroup" aria-label={label} className={cn("grid gap-2", columns === 2 && "grid-cols-2")}>
    {options.map((option) => {
      const isSelected = option.value === value;
      return (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={isSelected}
          onClick={() => onChange(option.value)}
          className={cn(
            "flex items-start gap-3 rounded-xl border px-3.5 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3e5d8f]/30",
            !isSelected && "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50",
            isSelected && option.tone !== "danger" && "border-[#3e5d8f] bg-[#3e5d8f]/[0.05]",
            isSelected && option.tone === "danger" && "border-rose-400 bg-rose-50/60"
          )}
        >
          <span
            className={cn(
              "mt-0.5 shrink-0",
              isSelected ? (option.tone === "danger" ? "text-rose-600" : "text-[#3e5d8f]") : "text-slate-400"
            )}
          >
            {option.icon}
          </span>
          <span className="min-w-0">
            <span className="block text-sm font-semibold text-slate-800">{option.title}</span>
            <span className="block text-xs leading-relaxed text-slate-500">{option.description}</span>
          </span>
        </button>
      );
    })}
  </div>
);

const NoteField = ({
  id,
  label,
  value,
  placeholder,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  placeholder: string;
  onChange: (value: string) => void;
}) => (
  <div className="flex flex-col gap-1.5">
    <label htmlFor={id} className="text-xs font-semibold text-slate-600">
      {label}
    </label>
    <Textarea
      id={id}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      placeholder={placeholder}
      rows={3}
      className="rounded-xl border-slate-200 text-sm focus-visible:border-[#3e5d8f] focus-visible:ring-[#3e5d8f]/20"
    />
  </div>
);

const InfoBlock = ({
  tone,
  icon,
  title,
  children,
}: {
  tone: "info" | "success" | "danger" | "neutral";
  icon: ReactNode;
  title: string;
  children?: ReactNode;
}) => {
  const toneClass = {
    info: "border-violet-100 bg-violet-50 text-violet-900",
    success: "border-emerald-100 bg-emerald-50 text-emerald-900",
    danger: "border-rose-100 bg-rose-50 text-rose-900",
    neutral: "border-slate-200 bg-slate-50 text-slate-800",
  } as const;
  return (
    <div className={cn("flex gap-3 rounded-xl border px-3.5 py-3", toneClass[tone])}>
      <span className="mt-0.5 shrink-0">{icon}</span>
      <div className="min-w-0 text-sm">
        <p className="font-semibold">{title}</p>
        {children && <div className="mt-1 whitespace-pre-wrap break-words text-xs leading-relaxed opacity-90">{children}</div>}
      </div>
    </div>
  );
};

const EffortActionPanel = ({
  detail,
  claiming,
  copyingTemplate,
  markingMailRequested,
  onClaim,
  onCopyTemplate,
  onMarkMailRequested,
  onRequestAction,
  onDownloadReport,
}: EffortActionPanelProps) => {
  const isApproved = detail.status === TicketEffortStatus.CustomerApproved;
  const isReturned = isEffortReturned(detail.status);
  const isWaitingCustomer =
    detail.status === TicketEffortStatus.WaitingCustomerApproval ||
    detail.status === TicketEffortStatus.MailEffortRequested;
  const rejectedByCustomer = isReturned && Boolean(detail.customerApprovedByUserName);

  const managerChoices: ChoiceOption<ManagerChoice>[] = [];
  if (detail.canRequestMailEffort && !isApproved) {
    managerChoices.push({
      value: "mail",
      title: isWaitingCustomer ? "Müşteriye tekrar hatırlat" : "Müşteriye mail ile sor",
      description: "Efor şablonunu kopyalayıp Outlook'tan müşteriye gönderin.",
      icon: <Mail className="h-4 w-4" aria-hidden />,
    });
  }
  if (detail.canManagerApprove) {
    managerChoices.push({
      value: "self-approve",
      title: "Kendim onaylıyorum",
      description: "Müşteriye sormadan, açıklama yazarak onaylayın.",
      icon: <BadgeCheck className="h-4 w-4" aria-hidden />,
    });
  }
  if (detail.canReturn) {
    managerChoices.push({
      value: "return",
      title: "Düzeltme için geri gönder",
      description: "Efor girişi departmana yeniden açılır.",
      icon: <RotateCcw className="h-4 w-4" aria-hidden />,
      tone: "danger",
    });
  }

  const [managerChoice, setManagerChoice] = useState<ManagerChoice>(managerChoices[0]?.value ?? "mail");
  const [customerDecision, setCustomerDecision] = useState<CustomerDecision>("approve");
  const [note, setNote] = useState("");
  const [templateCopied, setTemplateCopied] = useState(false);

  const handleCopyTemplate = async () => {
    const copied = await onCopyTemplate();
    if (copied) setTemplateCopied(true);
  };

  const handleManagerChoiceChange = (choice: ManagerChoice) => {
    setManagerChoice(choice);
    setNote("");
  };

  const handleCustomerDecisionChange = (decision: CustomerDecision) => {
    setCustomerDecision(decision);
    setNote("");
  };

  if (isApproved) {
    return (
      <div className="flex flex-col gap-3">
        <InfoBlock tone="success" icon={<CheckCircle2 className="h-4 w-4" aria-hidden />} title="Efor onaylandı">
          {detail.customerApprovedByUserName || "Onaylayan"}
          {detail.customerApprovedAt ? ` · ${formatDateTime(detail.customerApprovedAt)}` : ""}
          {detail.returnNote ? `\nOnay açıklaması: ${detail.returnNote}` : ""}
        </InfoBlock>
        <p className="text-xs text-slate-500">Talep tekrar açık duruma döndü; çalışma planlanabilir.</p>
        <Button type="button" onClick={onDownloadReport} className={cn(effortPrimaryButtonClass, "w-full")}>
          <Download className="h-4 w-4" />
          Onay raporunu indir
        </Button>
      </div>
    );
  }

  if (isReturned) {
    return (
      <div className="flex flex-col gap-3">
        <InfoBlock
          tone="danger"
          icon={<XCircle className="h-4 w-4" aria-hidden />}
          title={rejectedByCustomer ? "Müşteri reddetti" : "Düzeltme için geri gönderildi"}
        >
          {rejectedByCustomer ? detail.customerApprovedByUserName : detail.effortManagerUserName || "Efor yöneticisi"}
          {detail.returnedAt ? ` · ${formatDateTime(detail.returnedAt)}` : ""}
          {detail.returnNote ? `\n${rejectedByCustomer ? "Red nedeni" : "Not"}: ${detail.returnNote}` : ""}
        </InfoBlock>
        <p className="text-xs leading-relaxed text-slate-500">
          Efor girişi departmana yeniden açıldı. Departman yöneticisi düzeltip tekrar gönderdiğinde kayıt efor
          yöneticisine döner.
        </p>
      </div>
    );
  }

  const sections: ReactNode[] = [];

  if (detail.canClaim) {
    sections.push(
      <div key="claim" className="flex flex-col gap-3">
        <p className="text-sm text-slate-600">
          Bu kayıt henüz kimse tarafından incelenmiyor. Üstlendiğinizde diğer efor yöneticileri kaydın sizde olduğunu
          görür.
        </p>
        <Button
          type="button"
          onClick={onClaim}
          disabled={claiming}
          className={cn(effortPrimaryButtonClass, "w-full")}
        >
          {claiming ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserCheck className="h-4 w-4" />}
          İncelemeyi üstlen
        </Button>
      </div>
    );
  }

  if (isWaitingCustomer && !detail.canDecideCustomerApproval) {
    sections.push(
      <InfoBlock
        key="waiting"
        tone="info"
        icon={<Clock3 className="h-4 w-4" aria-hidden />}
        title="Müşteri kararı bekleniyor"
      >
        {detail.status === TicketEffortStatus.MailEffortRequested ? "Mail ile soruldu" : "Uygulamada onaya sunuldu"}
        {detail.customerApprovedByUserName ? ` · ${detail.customerApprovedByUserName}` : ""}
      </InfoBlock>
    );
  }

  if (detail.canDecideCustomerApproval) {
    const isReject = customerDecision === "reject";
    sections.push(
      <div key="decide" className="flex flex-col gap-3">
        <p className="text-sm text-slate-600">
          Soldaki yapılacak işleri ve adam gün toplamını inceleyip kararınızı verin.
        </p>
        <ChoiceGroup
          label="Efor kararı"
          columns={2}
          value={customerDecision}
          onChange={handleCustomerDecisionChange}
          options={[
            {
              value: "approve",
              title: "Onaylıyorum",
              description: "Çalışma planlanır",
              icon: <CheckCircle2 className="h-4 w-4" aria-hidden />,
            },
            {
              value: "reject",
              title: "Reddediyorum",
              description: "Departmana döner",
              icon: <XCircle className="h-4 w-4" aria-hidden />,
              tone: "danger",
            },
          ]}
        />
        <NoteField
          id="customer-decision-note"
          label={isReject ? "Red nedeni (zorunlu)" : "Not (isteğe bağlı)"}
          value={note}
          onChange={setNote}
          placeholder={isReject ? "Neden reddettiğinizi yazın" : "İsterseniz kısa bir not ekleyin"}
        />
        <Button
          type="button"
          onClick={() => onRequestAction(isReject ? "reject" : "approve", note)}
          disabled={isReject && note.trim() === ""}
          className={cn(
            "h-10 w-full rounded-xl text-white",
            isReject ? "bg-rose-600 hover:bg-rose-700" : "bg-emerald-600 hover:bg-emerald-700"
          )}
        >
          {isReject ? <XCircle className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
          Kararı gönder
        </Button>
      </div>
    );
  }

  if (managerChoices.length > 0) {
    const activeChoice = managerChoices.some((choice) => choice.value === managerChoice)
      ? managerChoice
      : managerChoices[0].value;
    const hasPriorSection = sections.length > 0;

    sections.push(
      <div key="manager" className="flex flex-col gap-3">
        <p className="text-sm text-slate-600">
          {hasPriorSection ? "Diğer seçenekler" : "Bu efor teklifi için ne yapmak istiyorsunuz?"}
        </p>
        <ChoiceGroup
          label="Efor yöneticisi işlemi"
          value={activeChoice}
          onChange={handleManagerChoiceChange}
          options={managerChoices}
        />

        {activeChoice === "mail" && (
          <ol className="flex flex-col gap-2.5 rounded-xl bg-slate-50 p-3">
            <li className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-slate-500">Adım 1 · Şablonu kopyalayın</span>
              <Button
                type="button"
                variant="outline"
                onClick={() => void handleCopyTemplate()}
                disabled={copyingTemplate}
                className={cn(effortSecondaryButtonClass, "w-full")}
              >
                {copyingTemplate ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : templateCopied ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
                {templateCopied ? "Şablon kopyalandı" : "Mail şablonunu kopyala"}
              </Button>
              <span className="text-xs text-slate-400">Outlook'ta yeni mailin gövdesine Ctrl+V ile yapıştırın.</span>
            </li>
            {!isWaitingCustomer && (
              <li className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-slate-500">Adım 2 · Gönderdiğinizi işaretleyin</span>
                <Button
                  type="button"
                  onClick={onMarkMailRequested}
                  disabled={markingMailRequested}
                  className={cn(effortPrimaryButtonClass, "w-full")}
                >
                  {markingMailRequested ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  Maili gönderdim, onaya al
                </Button>
                <span className="text-xs text-slate-400">Kayıt "Mail ile efor istendi" durumuna geçer.</span>
              </li>
            )}
          </ol>
        )}

        {activeChoice === "self-approve" && (
          <>
            <NoteField
              id="manager-approve-note"
              label="Onay açıklaması (zorunlu)"
              value={note}
              onChange={setNote}
              placeholder="Neden müşteriye sormadan onayladığınızı yazın"
            />
            <Button
              type="button"
              onClick={() => onRequestAction("manager-approve", note)}
              disabled={note.trim() === ""}
              className="h-10 w-full rounded-xl bg-emerald-600 text-white hover:bg-emerald-700"
            >
              <BadgeCheck className="h-4 w-4" />
              Onayla
            </Button>
          </>
        )}

        {activeChoice === "return" && (
          <>
            <NoteField
              id="return-note"
              label="Geri gönderme notu (zorunlu)"
              value={note}
              onChange={setNote}
              placeholder="Neyin düzeltilmesi gerektiğini yazın"
            />
            <Button
              type="button"
              onClick={() => onRequestAction("return", note)}
              disabled={note.trim() === ""}
              className="h-10 w-full rounded-xl bg-rose-600 text-white hover:bg-rose-700"
            >
              <RotateCcw className="h-4 w-4" />
              Geri gönder
            </Button>
          </>
        )}
      </div>
    );
  }

  if (sections.length === 0) {
    return (
      <InfoBlock tone="neutral" icon={<Clock3 className="h-4 w-4" aria-hidden />} title="Sizden beklenen bir işlem yok">
        Kayıt şu an başka bir kişinin aksiyonunu bekliyor.
      </InfoBlock>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {sections.map((section, index) => (
        <div key={index} className={cn(index > 0 && "border-t border-slate-100 pt-4")}>
          {section}
        </div>
      ))}
    </div>
  );
};

export default EffortActionPanel;
