"use client";

import { useRouter } from "next/navigation";
import { BentoCard } from "@/components/ui/BentoCard";
import { StatusChip, type StatusTone } from "@/components/ui/Chip";
import { EmptyState } from "@/components/ui/EmptyState";
import { workspaceFx as fx } from "@/components/ui/WorkspaceHero";
import { useToast } from "@/components/ui/Toast";
import { trebovanjeSr as t } from "@/lib/i18n/trebovanje";
import { formatQty } from "@/lib/stock/math";
import type { CookIngredientOption, CookRequestRow, CookShortageRow, RequestStatus } from "@/lib/trebovanje/types";
import { cn } from "@/lib/utils/cn";
import { RequestForm } from "./RequestForm";
import { TrebovanjePage } from "./TrebovanjeHero";
import "@/components/ui/workspace.css";
import "./trebovanje.css";

const STATUS_TONE: Record<RequestStatus, StatusTone> = {
  na_cekanju: "warn",
  naruceno: "info",
  primljeno: "ok",
  odbijeno: "neutral",
};

const DAYS = ["Ned", "Pon", "Uto", "Sre", "Čet", "Pet", "Sub"];

/** "{Dan} {HH:mm}" within the last 6 days, else "dd.mm." (Europe/Belgrade). */
export function formatSent(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("sr-Latn-RS", {
    timeZone: "Europe/Belgrade",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    weekday: "short",
    hour12: false,
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  const ageDays = (now.getTime() - date.getTime()) / 86_400_000;
  if (ageDays < 6) {
    const local = new Date(date.toLocaleString("en-US", { timeZone: "Europe/Belgrade" }));
    return `${DAYS[local.getDay()]} ${get("hour")}:${get("minute")}`;
  }
  return `${get("day")}.${get("month")}.`;
}

export function CookTrebovanje({
  hasVenue,
  options,
  requests,
  shortages,
  loadError,
}: {
  hasVenue: boolean;
  options: CookIngredientOption[];
  requests: CookRequestRow[];
  shortages: CookShortageRow[];
  loadError: boolean;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const pending = requests.filter((r) => r.status === "na_cekanju").length;

  return (
    <TrebovanjePage
      pill={pending > 0 ? t.leadCookPending.replace("{n}", String(pending)) : null}
      lead={t.leadCook}
    >
      {loadError ? <p role="alert" className="text-ui-sm text-danger">{t.loadError}</p> : null}
      {!hasVenue ? (
        <EmptyState title={t.noVenue} />
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,3.4fr)]">
          <div className="grid gap-4">
          <BentoCard data-spotlight className={cn("ws-panel fx-spot-border", fx.panel)} headerClassName="ws-panel-head" header={<h2 className="text-ui-lg font-semibold">{t.formTitle}</h2>}>
            <RequestForm
              wide
              options={options}
              submitLabel={t.send}
              footer={t.formFooter}
              onSent={() => {
                toast(t.sent);
                router.refresh();
              }}
            />
          </BentoCard>

            <BentoCard data-spotlight className={cn("ws-panel fx-spot-border", fx.panel)} headerClassName="ws-panel-head" flush={requests.length > 0} header={<h2 className="flex items-center gap-2 text-ui-lg font-semibold">{t.myRequests}{requests.length ? <span className="count-pill">{requests.length}</span> : null}</h2>}>
              {requests.length === 0 ? (
                <p className="text-ui-sm text-text-3">{t.myRequestsEmpty}</p>
              ) : (
                <table className="app-table table-cards">
                  <thead>
                    <tr>
                      <th scope="col">{t.fieldIngredient}</th>
                      <th scope="col" className="num">{t.fieldQty}</th>
                      <th scope="col">{t.colSent}</th>
                      <th scope="col">{t.colStatus}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {requests.map((r) => (
                      <tr key={r.id}>
                        <td>
                          <div className="ws-name">
                            <span className="ws-tile" aria-hidden="true">{r.ingredientName.trim().charAt(0).toUpperCase() || "?"}</span>
                            <div className="min-w-0">
                              <p className="font-semibold text-text">{r.ingredientName}</p>
                              {r.reason ? <p className="text-ui-sm text-text-3">{r.reason}</p> : null}
                            </div>
                          </div>
                        </td>
                        <td className="num">
                          <span className="card-field-label">{t.fieldQty}</span>
                          {formatQty(r.qty)} {r.unit}
                        </td>
                        <td>
                          <span className="card-field-label">{t.colSent}</span>
                          {formatSent(r.createdAt)}
                        </td>
                        <td>
                          <StatusChip tone={STATUS_TONE[r.status]} dot>{t.status[r.status]}</StatusChip>
                          {r.purchaseOrderNumber ? (
                            <p className="mt-1 text-ui-xs text-text-3">
                              {t.inOrder.replace("{broj}", r.purchaseOrderNumber)}
                            </p>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </BentoCard>
          </div>

            <BentoCard
              data-spotlight
              className={cn("ws-panel fx-spot-border", fx.panel)}
              headerClassName="ws-panel-head"
              flush={shortages.length > 0}
              header={<h2 className="text-ui-lg font-semibold">{t.onList}</h2>}
              footer={<span>{t.onListFooter}</span>}
            >
              {shortages.length === 0 ? (
                <p className="text-ui-sm text-text-3">{t.onListEmpty}</p>
              ) : (
                <ul className="tb-lst">
                  {shortages.map((s) => (
                    <li key={`${s.ingredientId}-${s.status}`} data-status={s.status}>
                      <span className="tr-dot" aria-hidden="true" />
                      <span className="tb-nm">
                        <b>{s.name}</b>
                        <small>{s.status === "nestalo" ? t.srcOut : s.status === "zahtev" ? t.srcRequest : t.srcLow}</small>
                      </span>
                      <span className="tb-r tabular-nums">
                        {s.qty > 0 ? `${formatQty(s.qty)} ${s.unit}` : t.srcOut}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </BentoCard>
        </div>
      )}
    </TrebovanjePage>
  );
}
