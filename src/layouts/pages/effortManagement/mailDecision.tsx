import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import logo from "assets/images/vesapng.png";
import { Button } from "components/ui/button";
import { Skeleton } from "components/ui/skeleton";
import { Textarea } from "components/ui/textarea";
import { cn } from "lib/utils";
import {
  decideCustomerApprovalByMail,
  fetchMailDecisionPreview,
  readEffortApiError,
} from "./api";
import { formatManDays } from "./shared";
import type { MailDecisionPreviewDto } from "./types";

type DecisionAction = "approve" | "reject";

const DECISION_OPTIONS: {
  value: DecisionAction;
  title: string;
  description: string;
  icon: ReactNode;
}[] = [
  {
    value: "approve",
    title: "Onaylıyorum",
    description: "Çalışma planlamaya alınır.",
    icon: <CheckCircle2 className="h-5 w-5" aria-hidden />,
  },
  {
    value: "reject",
    title: "Reddediyorum",
    description: "Talep, nedeniyle birlikte departmana geri döner.",
    icon: <XCircle className="h-5 w-5" aria-hidden />,
  },
];

const ResultMessage = ({
  tone,
  title,
  children,
}: {
  tone: "success" | "error";
  title: string;
  children: ReactNode;
}) => (
  <div
    role={tone === "error" ? "alert" : "status"}
    className={cn(
      "flex items-start gap-3 rounded-2xl border px-5 py-4 text-sm",
      tone === "success" && "border-emerald-200 bg-emerald-50 text-emerald-900",
      tone === "error" && "border-rose-200 bg-rose-50 text-rose-900"
    )}
  >
    {tone === "success" ? (
      <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" aria-hidden />
    ) : (
      <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" aria-hidden />
    )}
    <div>
      <p className="font-semibold">{title}</p>
      <p className="mt-1 leading-relaxed">{children}</p>
    </div>
  </div>
);

const MailDecisionPage = () => {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token")?.trim() ?? "";
  const actionParam = (searchParams.get("action") ?? "approve").toLowerCase();
  const initialAction: DecisionAction = actionParam === "reject" ? "reject" : "approve";

  const [preview, setPreview] = useState<MailDecisionPreviewDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [doneMessage, setDoneMessage] = useState<string | null>(null);
  const [action, setAction] = useState<DecisionAction>(initialAction);
  const [note, setNote] = useState("");

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      if (!token) {
        setError("Karar bağlantısı eksik veya geçersiz.");
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);
      try {
        const data = await fetchMailDecisionPreview(token);
        if (cancelled) return;
        setPreview(data);
        if (!data.canDecide && data.message) {
          setError(data.message);
        }
      } catch (loadError) {
        if (cancelled) return;
        setError(readEffortApiError(loadError));
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [token]);

  const isReject = action === "reject";
  const canSubmit = useMemo(() => {
    if (!preview?.canDecide || submitting || !token) return false;
    return !(isReject && note.trim() === "");
  }, [preview?.canDecide, submitting, token, isReject, note]);

  const handleSubmit = async () => {
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);
    try {
      await decideCustomerApprovalByMail(token, action === "approve", note);
      setDoneMessage(
        action === "approve"
          ? "Efor teklifini onayladınız. Çalışma planlamaya alınacak, teşekkür ederiz."
          : "Efor teklifini reddettiniz. Nedeniniz ilgili departmana iletildi."
      );
      setPreview((prev) => (prev ? { ...prev, canDecide: false } : prev));
    } catch (submitError) {
      setError(readEffortApiError(submitError));
    } finally {
      setSubmitting(false);
    }
  };

  const items = preview?.items ?? [];
  const showDecisionForm = Boolean(preview?.canDecide) && !doneMessage;

  return (
    <div className="min-h-screen bg-[#f4f7fc] px-4 py-8 sm:px-6 sm:py-12">
      <main className="mx-auto flex w-full max-w-2xl flex-col gap-5">
        <header className="flex items-center justify-between gap-4">
          <img src={logo} alt="Vesacons" className="h-8 w-auto" />
          <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[#3e5d8f]">Efor onayı</span>
        </header>

        <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm shadow-slate-200/60">
          <div className="h-[3px] bg-gradient-to-r from-[#3e5d8f] via-[#5272a8] to-[#8aaad4]" />

          {loading ? (
            <div className="flex flex-col gap-4 p-6" aria-busy="true" aria-label="Kayıt yükleniyor">
              <Skeleton className="h-6 w-2/3" />
              <Skeleton className="h-4 w-1/3" />
              <Skeleton className="h-28 w-full rounded-xl" />
            </div>
          ) : (
            <div className="flex flex-col gap-6 p-6">
              <div>
                <h1 className="text-xl font-semibold text-slate-900">
                  {preview ? "Efor teklifi onayınızı bekliyor" : "Efor onay talebi"}
                </h1>
                {preview && (
                  <p className="mt-1 text-sm text-slate-500">
                    #{preview.ticketNumber} · {preview.title?.trim() || "—"}
                    {preview.customerName?.trim() ? ` · ${preview.customerName.trim()}` : ""}
                  </p>
                )}
              </div>

              {doneMessage && (
                <ResultMessage tone="success" title="Kararınız kaydedildi">
                  {doneMessage}
                </ResultMessage>
              )}

              {!doneMessage && error && !preview?.canDecide && (
                <ResultMessage tone="error" title="Bu bağlantıyla işlem yapılamıyor">
                  {error}
                </ResultMessage>
              )}

              {preview && (
                <>
                  <div className="flex flex-wrap items-start gap-8">
                    <div>
                      <p className="text-xs font-medium text-slate-500">Toplam efor</p>
                      <p className="text-3xl font-bold tabular-nums tracking-tight text-[#3e5d8f]">
                        {formatManDays(preview.totalInvoiceHours)}
                        <span className="ml-1.5 text-base font-semibold text-slate-500">adam gün</span>
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-slate-500">İş kalemi</p>
                      <p className="text-xl font-bold tabular-nums text-slate-800">{items.length}</p>
                    </div>
                  </div>

                  <div className="overflow-hidden rounded-xl border border-slate-200">
                    <table className="w-full text-sm">
                      <caption className="sr-only">Yapılacak işler ve adam gün değerleri</caption>
                      <thead className="bg-slate-50 text-xs text-slate-500">
                        <tr>
                          <th scope="col" className="px-4 py-2.5 text-left font-semibold">
                            Yapılacak iş
                          </th>
                          <th scope="col" className="w-28 px-4 py-2.5 text-right font-semibold">
                            Adam gün
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {items.length === 0 ? (
                          <tr>
                            <td colSpan={2} className="px-4 py-6 text-center text-slate-400">
                              Efor kaydı bulunamadı.
                            </td>
                          </tr>
                        ) : (
                          items.map((item) => (
                            <tr key={item.id}>
                              <td className="whitespace-pre-wrap break-words px-4 py-3 text-slate-700">
                                {item.description?.trim() || "—"}
                              </td>
                              <td className="px-4 py-3 text-right font-semibold tabular-nums text-slate-900">
                                {formatManDays(item.invoiceHours)}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

              {showDecisionForm && (
                <section aria-labelledby="mail-decision-heading" className="flex flex-col gap-4 border-t border-slate-100 pt-6">
                  <h2 id="mail-decision-heading" className="text-sm font-semibold text-slate-800">
                    Kararınız
                  </h2>

                  <div role="radiogroup" aria-label="Karar seçimi" className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {DECISION_OPTIONS.map((option) => {
                      const isSelected = action === option.value;
                      const isRejectOption = option.value === "reject";
                      return (
                        <button
                          key={option.value}
                          type="button"
                          role="radio"
                          aria-checked={isSelected}
                          onClick={() => setAction(option.value)}
                          className={cn(
                            "flex items-start gap-3 rounded-xl border px-4 py-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3e5d8f]/30",
                            !isSelected && "border-slate-200 bg-white text-slate-400 hover:border-slate-300 hover:bg-slate-50",
                            isSelected && !isRejectOption && "border-emerald-500 bg-emerald-50/70 text-emerald-600",
                            isSelected && isRejectOption && "border-rose-400 bg-rose-50/70 text-rose-600"
                          )}
                        >
                          <span className="mt-0.5 shrink-0">{option.icon}</span>
                          <span>
                            <span className="block text-sm font-semibold text-slate-800">{option.title}</span>
                            <span className="block text-xs text-slate-500">{option.description}</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="mail-decision-note" className="text-xs font-semibold text-slate-600">
                      {isReject ? "Red nedeni (zorunlu)" : "Not (isteğe bağlı)"}
                    </label>
                    <Textarea
                      id="mail-decision-note"
                      value={note}
                      onChange={(event) => setNote(event.target.value)}
                      placeholder={isReject ? "Neden reddettiğinizi yazın" : "İsterseniz kısa bir not ekleyin"}
                      rows={4}
                      className="rounded-xl border-slate-200 focus-visible:border-[#3e5d8f] focus-visible:ring-[#3e5d8f]/20"
                    />
                  </div>

                  {error && (
                    <p className="text-sm text-rose-600" role="alert">
                      {error}
                    </p>
                  )}

                  <Button
                    type="button"
                    onClick={() => void handleSubmit()}
                    disabled={!canSubmit}
                    className={cn(
                      "h-11 w-full rounded-xl text-white disabled:opacity-50 sm:w-auto sm:self-start sm:px-8",
                      isReject ? "bg-rose-600 hover:bg-rose-700" : "bg-emerald-600 hover:bg-emerald-700"
                    )}
                  >
                    {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
                    {isReject ? "Reddi gönder" : "Onayı gönder"}
                  </Button>
                </section>
              )}
            </div>
          )}
        </section>

        <p className="text-center text-xs text-slate-400">
          Bu sayfa size gönderilen mail bağlantısıyla açıldı. Sorularınız için Vesacons destek ekibiyle iletişime geçin.
        </p>
      </main>
    </div>
  );
};

export default MailDecisionPage;
