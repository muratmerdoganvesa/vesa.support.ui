import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, ClipboardList, Download, FileText, Info, Loader2, MessageSquare, UserRound } from "lucide-react";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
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
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "components/ui/breadcrumb";
import { Button } from "components/ui/button";
import { Skeleton } from "components/ui/skeleton";
import { cn } from "lib/utils";
import {
  claimEffortManagement,
  decideCustomerApproval,
  fetchEffortManagementDetail,
  fetchEffortManagementEfforts,
  managerApproveEffort,
  markMailEffortRequested,
  readEffortApiError,
  returnEffortManagement,
} from "./api";
import { downloadApprovedEffortHtml } from "./approvedEffortReport";
import { openExternalEffortMailInOutlook } from "./effortMailDraft";
import EffortActionPanel, { type EffortPanelAction } from "./components/EffortActionPanel";
import EffortItemsSection from "./components/EffortItemsSection";
import {
  EffortAlert,
  EffortCollapsibleSection,
  EffortEmptyState,
  EffortInfoItem,
  EffortPageHeader,
  EffortPageShell,
  EffortStageProgress,
  EffortStatusBadge,
  effortSecondaryButtonClass,
  formatDateTime,
  formatHours,
  formatManDays,
  isEffortReturned,
} from "./shared";
import { TicketEffortStatus } from "./types";
import type { TicketEffortManagementDetailDto, TicketEffortManagementEffortsDto } from "./types";

type PendingAction = { action: EffortPanelAction; note: string };

const CONFIRM_COPY: Record<
  EffortPanelAction,
  { title: string; description: string; actionLabel: string; destructive?: boolean }
> = {
  approve: {
    title: "Eforu onaylıyor musunuz?",
    description: "Onay sonrası efor onaylandı durumuna geçer ve talep tekrar açık olur.",
    actionLabel: "Onaylıyorum",
  },
  reject: {
    title: "Eforu reddetmek istiyor musunuz?",
    description: "Red nedeni departman yöneticisine iletilecek ve efor girişi yeniden açılacak.",
    actionLabel: "Reddediyorum",
    destructive: true,
  },
  return: {
    title: "Eforu geri göndermek istiyor musunuz?",
    description: "Efor girişi yeniden açılır; departman yöneticisi düzeltip tekrar gönderebilir.",
    actionLabel: "Geri gönder",
    destructive: true,
  },
  "manager-approve": {
    title: "Müşteriye sormadan onaylıyor musunuz?",
    description: "Efor doğrudan onaylanacak ve talep tekrar açık olacak.",
    actionLabel: "Onayla",
  },
};

const SUCCESS_COPY: Record<EffortPanelAction, string> = {
  approve: "Efor onaylandı.",
  reject: "Efor reddedildi ve departmana iletildi.",
  return: "Efor düzeltme için geri gönderildi.",
  "manager-approve": "Efor yönetici onayı ile tamamlandı.",
};

const REQUIRED_NOTE_COPY: Partial<Record<EffortPanelAction, string>> = {
  reject: "Red nedeni zorunludur.",
  return: "Geri gönderme notu zorunludur.",
  "manager-approve": "Onay açıklaması zorunludur.",
};

const DOWNLOADABLE_STATUSES: number[] = [
  TicketEffortStatus.SentToEffortManager,
  TicketEffortStatus.UnderReview,
  TicketEffortStatus.WaitingCustomerApproval,
  TicketEffortStatus.MailEffortRequested,
  TicketEffortStatus.CustomerApproved,
];

const hasVisibleRichText = (html?: string | null): boolean => {
  if (!html) return false;
  const text = html
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&#160;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  return text.length > 0;
};

const DetailSkeleton = () => (
  <div className="flex flex-col gap-5">
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {Array.from({ length: 4 }).map((_, index) => (
        <Skeleton key={index} className="h-10 rounded-lg" />
      ))}
    </div>
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="flex flex-col gap-4">
        <Skeleton className="h-24 rounded-2xl" />
        <Skeleton className="h-64 rounded-2xl" />
      </div>
      <Skeleton className="h-80 rounded-2xl" />
    </div>
  </div>
);

const MetricItem = ({ label, value, emphasized }: { label: string; value: string; emphasized?: boolean }) => (
  <div className="flex min-w-0 flex-col gap-1 px-5 py-4">
    <span className="text-xs font-medium text-slate-500">{label}</span>
    <span
      className={cn(
        "font-bold tabular-nums tracking-tight",
        emphasized ? "text-3xl text-[#3e5d8f]" : "text-xl text-slate-800"
      )}
    >
      {value}
    </span>
  </div>
);

const EffortManagementDetailPage = () => {
  const { id } = useParams<{ id: string }>();
  const actionPanelRef = useRef<HTMLElement | null>(null);
  const [detail, setDetail] = useState<TicketEffortManagementDetailDto | null>(null);
  const [efforts, setEfforts] = useState<TicketEffortManagementEffortsDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [claiming, setClaiming] = useState(false);
  const [copyingTemplate, setCopyingTemplate] = useState(false);
  const [markingMailRequested, setMarkingMailRequested] = useState(false);
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const load = async (recordId: string) => {
    const [detailData, effortData] = await Promise.all([
      fetchEffortManagementDetail(recordId),
      fetchEffortManagementEfforts(recordId),
    ]);
    setDetail(detailData);
    setEfforts(effortData);
  };

  useEffect(() => {
    if (!id) return;
    const run = async () => {
      try {
        setLoading(true);
        setError("");
        await load(id);
      } catch (loadError) {
        setDetail(null);
        setEfforts(null);
        setError(readEffortApiError(loadError));
      } finally {
        setLoading(false);
      }
    };
    void run();
  }, [id]);

  useEffect(() => {
    if (loading || !detail || window.location.hash !== "#approve") return;
    const timer = window.setTimeout(() => {
      actionPanelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 120);
    return () => window.clearTimeout(timer);
  }, [loading, detail?.id]);

  const resetMessages = () => {
    setError("");
    setSuccessMessage("");
  };

  const handleClaim = async () => {
    if (!id || claiming) return;
    try {
      setClaiming(true);
      resetMessages();
      await claimEffortManagement(id);
      await load(id);
      setSuccessMessage("Kayıt incelemenize alındı.");
    } catch (claimError) {
      setError(readEffortApiError(claimError));
    } finally {
      setClaiming(false);
    }
  };

  const handleCopyTemplate = async (): Promise<boolean> => {
    if (!detail || copyingTemplate) return false;
    try {
      setCopyingTemplate(true);
      resetMessages();
      setSuccessMessage(await openExternalEffortMailInOutlook(detail, efforts));
      return true;
    } catch (mailError) {
      setError(readEffortApiError(mailError));
      return false;
    } finally {
      setCopyingTemplate(false);
    }
  };

  const handleMarkMailRequested = async () => {
    if (!id || markingMailRequested) return;
    try {
      setMarkingMailRequested(true);
      resetMessages();
      await markMailEffortRequested(id);
      await load(id);
      setSuccessMessage("Kayıt müşteri onayına alındı. Müşterinin kararı bekleniyor.");
    } catch (submitError) {
      setError(readEffortApiError(submitError));
    } finally {
      setMarkingMailRequested(false);
    }
  };

  const handleRequestAction = (action: EffortPanelAction, note: string) => {
    const requiredNoteMessage = REQUIRED_NOTE_COPY[action];
    if (requiredNoteMessage && note.trim() === "") {
      setError(requiredNoteMessage);
      return;
    }
    setError("");
    setPendingAction({ action, note: note.trim() });
  };

  const runAction = async (recordId: string, { action, note }: PendingAction) => {
    if (action === "approve") return decideCustomerApproval(recordId, true, note);
    if (action === "reject") return decideCustomerApproval(recordId, false, note);
    if (action === "return") return returnEffortManagement(recordId, note);
    return managerApproveEffort(recordId, note);
  };

  const handleConfirm = async () => {
    if (!id || !pendingAction || confirmBusy) return;
    try {
      setConfirmBusy(true);
      resetMessages();
      await runAction(id, pendingAction);
      await load(id);
      setSuccessMessage(SUCCESS_COPY[pendingAction.action]);
      setPendingAction(null);
    } catch (actionError) {
      setError(readEffortApiError(actionError));
      setPendingAction(null);
    } finally {
      setConfirmBusy(false);
    }
  };

  const handleDownloadEffortReport = () => {
    if (!detail) return;
    try {
      setError("");
      downloadApprovedEffortHtml(detail, efforts);
    } catch (downloadError) {
      setError(downloadError instanceof Error ? downloadError.message : "Efor raporu indirilemedi.");
    }
  };

  const canViewActualHours = detail?.canViewActualHours !== false && efforts?.canViewActualHours !== false;
  const isReturned = isEffortReturned(detail?.status);
  const isApproved = detail?.status === TicketEffortStatus.CustomerApproved;
  const canDownloadReport = !isApproved && DOWNLOADABLE_STATUSES.includes(detail?.status ?? -1);
  const comments = detail?.comments ?? [];
  const ticketLabel = detail?.ticketNumber != null ? `#${detail.ticketNumber}` : "Efor detayı";
  const confirmCopy = pendingAction ? CONFIRM_COPY[pendingAction.action] : null;

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <EffortPageShell>
        <EffortPageHeader
          breadcrumb={
            <Breadcrumb>
              <BreadcrumbList>
                <BreadcrumbItem>
                  <BreadcrumbLink asChild>
                    <Link
                      to="/effortManagement"
                      className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-800"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
                      Efor listesi
                    </Link>
                  </BreadcrumbLink>
                </BreadcrumbItem>
                <BreadcrumbSeparator />
                <BreadcrumbItem>
                  <BreadcrumbPage className="text-slate-700">{ticketLabel}</BreadcrumbPage>
                </BreadcrumbItem>
              </BreadcrumbList>
            </Breadcrumb>
          }
          icon={<ClipboardList className="h-5 w-5" aria-hidden />}
          title={
            <span className="flex flex-wrap items-center gap-2">
              <span className="truncate">
                {ticketLabel}
                {detail?.title ? ` · ${detail.title}` : ""}
              </span>
              {detail && <EffortStatusBadge status={detail.status} label={detail.statusText} size="lg" />}
            </span>
          }
          description={
            detail ? (
              <span>
                {[detail.customerName, detail.departmentName].filter(Boolean).join(" · ") || "—"}
                {detail.sentByUserName && (
                  <span className="text-slate-400">
                    {" "}
                    · Gönderen {detail.sentByUserName}
                    {detail.sentAt ? `, ${formatDateTime(detail.sentAt)}` : ""}
                  </span>
                )}
              </span>
            ) : (
              "Seçilen efor kaydının detayları ve onay işlemleri"
            )
          }
          actions={
            canDownloadReport && (
              <Button
                type="button"
                variant="outline"
                onClick={handleDownloadEffortReport}
                aria-label={`${ticketLabel} efor raporunu indir`}
                className={effortSecondaryButtonClass}
              >
                <Download className="h-4 w-4" />
                Raporu indir
              </Button>
            )
          }
        />

        {error && <EffortAlert tone="error">{error}</EffortAlert>}
        {successMessage && <EffortAlert tone="success">{successMessage}</EffortAlert>}

        {loading ? (
          <DetailSkeleton />
        ) : (
          detail && (
            <>
              <section
                aria-label="Süreç durumu"
                className="rounded-2xl border border-slate-200/80 bg-white px-5 py-4 shadow-sm shadow-slate-200/40"
              >
                <EffortStageProgress status={detail.status} />
              </section>

              <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
                <div className="flex min-w-0 flex-col gap-5">
                  {!isReturned && (
                    <section
                      aria-label="Efor özeti"
                      className={cn(
                        "grid grid-cols-2 divide-slate-100 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm shadow-slate-200/40 sm:divide-x",
                        canViewActualHours && "sm:grid-cols-4"
                      )}
                    >
                      <MetricItem label="Toplam adam gün" value={formatManDays(efforts?.totalInvoiceHours)} emphasized />
                      {canViewActualHours && (
                        <MetricItem label="Fatura saati" value={formatHours(efforts?.totalInvoiceHours)} />
                      )}
                      {canViewActualHours && (
                        <MetricItem label="Fiili saat" value={formatHours(efforts?.totalEffortHours)} />
                      )}
                      <MetricItem label="Efor kalemi" value={String(efforts?.items?.length ?? 0)} />
                    </section>
                  )}

                  <EffortItemsSection
                    efforts={efforts}
                    canViewActualHours={canViewActualHours}
                    isReturned={isReturned}
                  />

                  <EffortCollapsibleSection title="Talep açıklaması" icon={<FileText className="h-4 w-4" aria-hidden />}>
                    <div className="px-5 py-4">
                      {hasVisibleRichText(detail.description) ? (
                        <div
                          className="prose prose-sm max-w-none text-slate-700 [&_p]:mb-2"
                          dangerouslySetInnerHTML={{ __html: detail.description ?? "" }}
                        />
                      ) : (
                        <p className="text-sm text-slate-400">Bu talep için açıklama bulunmuyor.</p>
                      )}
                    </div>
                  </EffortCollapsibleSection>

                  <EffortCollapsibleSection
                    title="Talep yorumları"
                    icon={<MessageSquare className="h-4 w-4" aria-hidden />}
                    badge={comments.length}
                  >
                    {comments.length === 0 ? (
                      <p className="px-5 py-4 text-sm text-slate-400">Bu talebe ait yorum yok.</p>
                    ) : (
                      <ol className="m-0 flex max-h-[32rem] list-none flex-col divide-y divide-slate-100 overflow-auto p-0">
                        {comments.map((comment) => (
                          <li key={comment.id} className="px-5 py-3.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="inline-flex items-center gap-2 text-sm font-semibold text-slate-800">
                                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#3e5d8f]/10 text-[#3e5d8f]">
                                  <UserRound className="h-3.5 w-3.5" aria-hidden />
                                </span>
                                {comment.createdByName || comment.createdBy || "—"}
                              </p>
                              <time className="text-xs text-slate-400" dateTime={comment.createdDate}>
                                {formatDateTime(comment.createdDate)}
                              </time>
                            </div>
                            {comment.body ? (
                              <div
                                className="mt-2 text-sm text-slate-700 [&_p]:mb-2"
                                dangerouslySetInnerHTML={{ __html: comment.body }}
                              />
                            ) : (
                              <p className="mt-2 text-sm text-slate-400">Yorum metni yok.</p>
                            )}
                          </li>
                        ))}
                      </ol>
                    )}
                  </EffortCollapsibleSection>

                  <EffortCollapsibleSection title="Talep bilgileri" icon={<Info className="h-4 w-4" aria-hidden />}>
                    <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 xl:grid-cols-3">
                      <EffortInfoItem label="Müşteri" value={detail.customerName} />
                      <EffortInfoItem label="Şirket" value={detail.workCompanyName} />
                      <EffortInfoItem label="Departman" value={detail.departmentName} />
                      <EffortInfoItem
                        label="Departman yöneticisi"
                        value={detail.departmentManagerName || detail.sentByUserName}
                      />
                      <EffortInfoItem label="Talep durumu" value={detail.ticketStatusText} />
                      <EffortInfoItem label="Öncelik" value={detail.priorityText} />
                      <EffortInfoItem label="Tip" value={detail.typeText} />
                      <EffortInfoItem label="Talep sahibi" value={detail.ticketOwnerName || detail.ticketCreatedBy} />
                      <EffortInfoItem label="Talep oluşturma" value={formatDateTime(detail.ticketCreatedDate)} />
                      {canViewActualHours && detail.effortManagerUserName && (
                        <EffortInfoItem
                          label="İnceleyen"
                          value={`${detail.effortManagerUserName}${
                            detail.effortManagerAssignedAt ? ` · ${formatDateTime(detail.effortManagerAssignedAt)}` : ""
                          }`}
                        />
                      )}
                    </div>
                  </EffortCollapsibleSection>
                </div>

                <div className="flex flex-col gap-4 lg:sticky lg:top-24">
                  <section
                    ref={actionPanelRef}
                    id="approve"
                    aria-labelledby="effort-next-step-heading"
                    className="scroll-mt-24 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_4px_40px_rgba(62,93,143,0.08)]"
                  >
                    <div className="h-[3px] bg-gradient-to-r from-[#3e5d8f] via-[#5272a8] to-[#8aaad4]" />
                    <div className="flex flex-col gap-4 p-5">
                      <h2 id="effort-next-step-heading" className="text-[15px] font-bold tracking-tight text-slate-900">
                        Sıradaki adım
                      </h2>
                      <EffortActionPanel
                        key={`${detail.id}-${detail.status}`}
                        detail={detail}
                        claiming={claiming}
                        copyingTemplate={copyingTemplate}
                        markingMailRequested={markingMailRequested}
                        onClaim={() => void handleClaim()}
                        onCopyTemplate={handleCopyTemplate}
                        onMarkMailRequested={() => void handleMarkMailRequested()}
                        onRequestAction={handleRequestAction}
                        onDownloadReport={handleDownloadEffortReport}
                      />
                    </div>
                  </section>

                  {hasVisibleRichText(detail.customerEffortContact) && (
                    <section
                      aria-labelledby="effort-customer-contact-heading"
                      className="rounded-2xl border border-slate-200/80 bg-white px-5 py-4 shadow-sm shadow-slate-200/40"
                    >
                      <h2 id="effort-customer-contact-heading" className="text-sm font-semibold text-slate-800">
                        Müşteri yetkilisi
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-500">Efor onayı için iletişime geçilecek kişi</p>
                      <div
                        className="prose prose-sm mt-3 max-h-56 max-w-none overflow-auto text-sm text-slate-700 [&_p]:mb-1"
                        dangerouslySetInnerHTML={{ __html: detail.customerEffortContact ?? "" }}
                      />
                    </section>
                  )}
                </div>
              </div>
            </>
          )
        )}

        {!loading && !detail && !error && (
          <EffortEmptyState
            icon={<ClipboardList className="h-6 w-6" aria-hidden />}
            title="Efor kaydı bulunamadı"
            description="Kayıt silinmiş veya görüntüleme yetkiniz olmayabilir."
          />
        )}
      </EffortPageShell>

      <AlertDialog
        open={pendingAction !== null}
        onOpenChange={(open) => {
          if (!open && !confirmBusy) setPendingAction(null);
        }}
      >
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>{confirmCopy?.title}</AlertDialogTitle>
            <AlertDialogDescription>{confirmCopy?.description}</AlertDialogDescription>
          </AlertDialogHeader>
          {pendingAction?.note && (
            <p className="whitespace-pre-wrap rounded-xl bg-slate-50 px-3.5 py-3 text-sm text-slate-700">
              {pendingAction.note}
            </p>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={confirmBusy}>Vazgeç</AlertDialogCancel>
            <AlertDialogAction
              disabled={confirmBusy}
              onClick={(event) => {
                event.preventDefault();
                void handleConfirm();
              }}
              className={cn(
                confirmCopy?.destructive ? "bg-rose-600 hover:bg-rose-700" : "bg-emerald-600 hover:bg-emerald-700"
              )}
            >
              {confirmBusy && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
              {confirmCopy?.actionLabel ?? "Onayla"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </DashboardLayout>
  );
};

export default EffortManagementDetailPage;
