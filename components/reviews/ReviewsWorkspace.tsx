"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition, type ReactNode } from "react";
import { BellRing, CalendarDays, MessageSquareReply, RefreshCw, Star, ThumbsDown, ThumbsUp, Unplug } from "lucide-react";
import { SpotlightGroup } from "@/components/marketing/SpotlightGroup";
import { LockGhostTable, LockPanel } from "@/components/plan/PremiumLock";
import { KpiCard } from "@/components/ui/KpiCard";
import { WorkspaceHero, workspaceFx as fx } from "@/components/ui/WorkspaceHero";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { useToast } from "@/components/ui/Toast";
import { reviewsCopy as c } from "@/lib/i18n/reviews";
import { minPlanFor } from "@/lib/plan/entitlements";
import {
  chooseReviewLocation,
  disconnectGoogleReviews,
  replyToReview,
  syncReviewsNow,
} from "@/lib/reviews/actions";
import { isNegative, REPLY_MAX_LENGTH, type LocationOption, type ReviewStats } from "@/lib/reviews/google";
import { cn } from "@/lib/utils/cn";

export type ReviewItem = {
  id: string;
  rating: number | null;
  comment: string | null;
  reviewerName: string | null;
  createdAt: string;
  replyComment: string | null;
};

export type ReviewsConnection = {
  status: "pick_location" | "active" | "error";
  email: string | null;
  locationTitle: string | null;
  locations: LocationOption[];
  lastSyncAt: string | null;
  lastError: string | null;
};

type Filter = "sve" | "lose" | "bez";

type State =
  | { kind: "none" }
  | { kind: "locked" }
  | { kind: "ready"; canManage: boolean; connection: ReviewsConnection | null; reviews: ReviewItem[]; stats: ReviewStats };

const CONNECT_HREF = "/api/google-reviews/connect";
const dateFmt = new Intl.DateTimeFormat("sr-Latn-RS", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Belgrade" });
const timeFmt = new Intl.DateTimeFormat("sr-Latn-RS", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Belgrade" });

function Stars({ rating }: { rating: number | null }) {
  if (rating === null) return null;
  return (
    <span className={cn("inline-flex gap-0.5", isNegative(rating) ? "text-danger-text" : "text-accent")} role="img" aria-label={c.stars(rating)}>
      {Array.from({ length: 5 }, (_, i) => (
        <Star key={i} className="size-4" fill={i < rating ? "currentColor" : "none"} aria-hidden="true" />
      ))}
    </span>
  );
}

const CARD = "tb-cd fx-spot-border";

function ReviewsPage({ pill, children }: { pill?: string | null; children: ReactNode }) {
  return (
    <SpotlightGroup className={cn("ws-page", fx.page)}>
      <WorkspaceHero
        id="reviews-title"
        title={c.title}
        pill={pill}
        lead={c.lead}
        icon={<Star />}
        orbit={[<MessageSquareReply key="r" />, <ThumbsUp key="t" />, <BellRing key="b" />]}
      />
      {children}
    </SpotlightGroup>
  );
}

function ConnectCard({ canManage, reconnect }: { canManage: boolean; reconnect?: string | null }) {
  return (
    <section data-spotlight className={cn(CARD, "grid gap-3 p-5")}>
      <h2 className="text-base font-semibold">{c.connectTitle}</h2>
      <p className="text-sm text-text-2">{reconnect ?? c.connectText}</p>
      {canManage ? (
        <div>
          {/* Običan link: ruta radi OAuth preusmerenje na Google. */}
          <a href={CONNECT_HREF} className={cn("fx-shine focus-ring inline-flex min-h-11 items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold", fx.cta)}>
            {reconnect ? c.reconnect : c.connectButton}
          </a>
        </div>
      ) : (
        <p className="text-sm text-muted">{c.connectManagerOnly}</p>
      )}
    </section>
  );
}

function PickLocation({ locations }: { locations: LocationOption[] }) {
  const router = useRouter();
  const { toast } = useToast();
  const [pending, start] = useTransition();
  const [choice, setChoice] = useState(locations[0]?.name ?? "");
  return (
    <section data-spotlight className={cn(CARD, "grid gap-3 p-5")}>
      <h2 className="text-base font-semibold">{c.pickTitle}</h2>
      <p className="text-sm text-text-2">{c.pickText}</p>
      <fieldset className="grid gap-2">
        <legend className="sr-only">{c.pickTitle}</legend>
        {locations.map((location) => (
          <label key={location.name} className="flex cursor-pointer items-start gap-3 rounded-lg border border-border bg-surface-2 px-3 py-2 transition-colors hover:border-[var(--accent-line)] has-[:checked]:border-[var(--accent-line)] has-[:checked]:bg-[var(--accent-soft)]">
            <input type="radio" name="location" value={location.name} checked={choice === location.name} onChange={() => setChoice(location.name)} className="mt-1" />
            <span className="min-w-0">
              <span className="block font-semibold text-text">{location.title}</span>
              {location.address ? <span className="block text-ui-xs text-muted">{location.address}</span> : null}
            </span>
          </label>
        ))}
      </fieldset>
      <div>
        <PrimaryButton
          loading={pending}
          disabled={!choice}
          onClick={() => start(async () => {
            const result = await chooseReviewLocation({ locationName: choice });
            if ("error" in result) toast(result.error.message, "danger");
            else router.refresh();
          })}
        >
          {c.pickButton}
        </PrimaryButton>
      </div>
    </section>
  );
}

function ReplyForm({ reviewId, onDone }: { reviewId: string; onDone: () => void }) {
  const router = useRouter();
  const { toast } = useToast();
  const [pending, start] = useTransition();
  const [text, setText] = useState("");
  const fieldId = `reply-${reviewId}`;
  return (
    <form
      className="grid gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        start(async () => {
          const result = await replyToReview({ reviewId, comment: text });
          if ("error" in result) {
            toast(result.error.message, "danger");
            return;
          }
          toast(c.replySent, "success");
          onDone();
          router.refresh();
        });
      }}
    >
      <label htmlFor={fieldId} className="sr-only">{c.yourReply}</label>
      <textarea
        id={fieldId}
        value={text}
        onChange={(event) => setText(event.target.value)}
        maxLength={REPLY_MAX_LENGTH}
        rows={3}
        placeholder={c.replyPlaceholder}
        className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text"
        required
      />
      <div className="flex flex-wrap gap-2">
        <PrimaryButton type="submit" size="sm" loading={pending} disabled={!text.trim()}>{c.replySend}</PrimaryButton>
        <PrimaryButton type="button" size="sm" variant="ghost" onClick={onDone} disabled={pending}>{c.replyCancel}</PrimaryButton>
      </div>
    </form>
  );
}

function ReviewCard({ review, canReply }: { review: ReviewItem; canReply: boolean }) {
  const [replying, setReplying] = useState(false);
  const negative = isNegative(review.rating);
  return (
    /* ! beats the glass card border (.page .tb-cd): unanswered bad reviews stay red. */
    <li data-spotlight className={cn(CARD, "grid gap-2 p-4 sm:p-5", negative && !review.replyComment && "!border-[rgba(239,68,68,0.45)]")}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Stars rating={review.rating} />
          <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full border border-[var(--accent-line)] bg-[var(--accent-soft)] text-ui-xs font-bold text-accent">{(review.reviewerName ?? c.guest).trim().charAt(0).toUpperCase()}</span>
          <span className="truncate font-semibold text-text">{review.reviewerName ?? c.guest}</span>
        </div>
        <time className="text-ui-xs text-muted" dateTime={review.createdAt}>{dateFmt.format(new Date(review.createdAt))}</time>
      </div>
      <p className={cn("whitespace-pre-line text-sm", review.comment ? "text-text-2" : "text-muted")}>{review.comment ?? c.noComment}</p>
      {review.replyComment ? (
        <div className="rounded-lg border-l-2 border-accent bg-surface-2 px-3 py-2">
          <p className="text-ui-xs font-semibold text-muted">{c.yourReply}</p>
          <p className="whitespace-pre-line text-sm text-text-2">{review.replyComment}</p>
        </div>
      ) : canReply ? (
        replying ? (
          <ReplyForm reviewId={review.id} onDone={() => setReplying(false)} />
        ) : (
          <div>
            <PrimaryButton size="sm" variant="outline" leftIcon={<MessageSquareReply aria-hidden="true" />} onClick={() => setReplying(true)}>
              {c.reply}
            </PrimaryButton>
          </div>
        )
      ) : null}
    </li>
  );
}

function ConnectionBar({ connection }: { connection: ReviewsConnection }) {
  const router = useRouter();
  const { toast } = useToast();
  const [pending, start] = useTransition();
  const run = (action: () => Promise<{ error: { message: string } } | { data: unknown }>, ok?: (data: unknown) => string) =>
    start(async () => {
      const result = await action();
      if ("error" in result) toast(result.error.message, "danger");
      else {
        if (ok) toast(ok(result.data), "success");
        router.refresh();
      }
    });
  return (
    <section data-spotlight className={cn(CARD, "flex flex-wrap items-center justify-between gap-3 px-5 py-4")}>
      <div className="min-w-0 text-sm">
        <p className="truncate font-semibold text-text">{connection.locationTitle ?? c.connectedAs(connection.email)}</p>
        <p className="text-ui-xs text-muted">
          {connection.email ? `${connection.email} · ` : ""}
          {connection.lastSyncAt ? c.lastSync(timeFmt.format(new Date(connection.lastSyncAt))) : c.neverSynced}
        </p>
        {connection.lastError ? <p className="text-ui-xs text-danger-text">{connection.lastError}</p> : null}
      </div>
      <div className="flex flex-wrap gap-2">
        <PrimaryButton
          size="sm"
          variant="outline"
          loading={pending}
          leftIcon={<RefreshCw aria-hidden="true" />}
          onClick={() => run(syncReviewsNow, (data) => c.synced((data as { fetched: number }).fetched))}
        >
          {c.syncNow}
        </PrimaryButton>
        <PrimaryButton
          size="sm"
          variant="ghost"
          disabled={pending}
          leftIcon={<Unplug aria-hidden="true" />}
          onClick={() => {
            if (window.confirm(c.disconnectConfirm)) run(disconnectGoogleReviews);
          }}
        >
          {c.disconnect}
        </PrimaryButton>
      </div>
    </section>
  );
}

export function ReviewsWorkspace({ state, notice, initialFilter }: { state: State; notice: string | null; initialFilter: Filter }) {
  const { toast } = useToast();
  const router = useRouter();
  const [filter, setFilter] = useState<Filter>(initialFilter);

  useEffect(() => {
    if (!notice) return;
    toast(notice, notice === c.connectedNotice ? "success" : "danger");
    // Skloni ?error= / ?connected= iz adrese da se poruka ne ponavlja.
    router.replace("/recenzije", { scroll: false });
  }, [notice, toast, router]);

  const reviews = useMemo(() => (state.kind === "ready" ? state.reviews : []), [state]);
  const visible = useMemo(() => reviews.filter((review) =>
    filter === "lose" ? isNegative(review.rating) : filter === "bez" ? review.replyComment === null : true,
  ), [reviews, filter]);

  if (state.kind === "none") {
    return (
      <ReviewsPage>
        <p className="text-sm text-text-2">{c.noWorkspace}</p>
      </ReviewsPage>
    );
  }
  if (state.kind === "locked") {
    return (
      <ReviewsPage>
        <LockPanel
          title={c.lockTitle}
          text={c.lockText}
          bullets={[...c.lockBullets]}
          unlockPlan={minPlanFor("reviewAlerts") ?? "pro"}
          preview={<LockGhostTable columns={c.lockColumns} />}
        />
      </ReviewsPage>
    );
  }

  const { canManage, connection, stats } = state;
  const active = connection?.status === "active";

  return (
    <ReviewsPage pill={stats.unreplied ? `${c.statUnreplied}: ${stats.unreplied}` : stats.average !== null ? `${c.statAverage} ${stats.average.toFixed(1)}★` : null}>

      {canManage && !connection ? <ConnectCard canManage /> : null}
      {canManage && connection?.status === "pick_location" ? <PickLocation locations={connection.locations} /> : null}
      {canManage && connection?.status === "error" ? <ConnectCard canManage reconnect={connection.lastError} /> : null}
      {canManage && active ? <ConnectionBar connection={connection} /> : null}
      {!canManage && reviews.length === 0 ? <ConnectCard canManage={false} /> : null}

      {reviews.length > 0 ? (
        <>
          <section className={cn("grid grid-cols-2 sm:grid-cols-4", fx.kpis)}>
            <KpiCard label={c.statAverage} icon={<Star />} value={stats.average === null ? "—" : stats.average.toFixed(1)} suffix="★" />
            <KpiCard label={c.statLast30} icon={<CalendarDays />} value={stats.last30} />
            <KpiCard label={c.statNegative30} icon={<ThumbsDown />} value={stats.negative30} tone={stats.negative30 > 0 ? "bad" : "default"} />
            <KpiCard label={c.statUnreplied} icon={<MessageSquareReply />} value={stats.unreplied} tone={stats.unreplied > 0 ? "warn" : "default"} />
          </section>

          <section className="grid gap-3">
            <SegmentedControl
              ariaLabel={c.filterAria}
              value={filter}
              onChange={setFilter}
              size="sm"
              options={[
                { value: "sve", label: c.filters.sve, badge: String(reviews.length) },
                { value: "lose", label: c.filters.lose },
                { value: "bez", label: c.filters.bez, badge: stats.unreplied ? String(stats.unreplied) : undefined },
              ]}
            />
            {visible.length === 0 ? (
              <p className="text-sm text-muted">{c.emptyFilter}</p>
            ) : (
              <ul className="grid gap-3">
                {visible.map((review) => (
                  <ReviewCard key={review.id} review={review} canReply={canManage && active} />
                ))}
              </ul>
            )}
          </section>
        </>
      ) : active ? (
        <p className="text-sm text-muted">{c.empty}</p>
      ) : null}
    </ReviewsPage>
  );
}
