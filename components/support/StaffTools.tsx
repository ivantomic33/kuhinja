"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { formatDateTime } from "@/lib/admin/format";
import { addTicketNoteAction, archiveCannedReplyAction, saveCannedReplyAction, setTicketMetaAction } from "@/lib/admin/ops-actions";
import { TICKET_TAGS, TICKET_TAG_LABEL, toggleTag, type TicketTag } from "@/lib/admin/ops-filters";
import type { ActionResult } from "@/lib/server/action";

type Admin = { id: string; name: string; role: string };
type Note = { id: string; author: string; body: string; at: string };
type Canned = { id: string; title: string; body: string };

function errorOf(result: ActionResult<unknown>): string | null {
  return "error" in result && result.error ? result.error.message : null;
}

/**
 * Internal ticket tools (staff only, never visible to the customer):
 * assignee, tags, internal notes and the canned reply list.
 */
export function StaffTools({
  ticketId,
  assignedTo,
  tags,
  notes,
  admins,
  canned,
  me,
  canEdit,
}: {
  ticketId: string;
  assignedTo: string | null;
  tags: string[];
  notes: Note[];
  admins: Admin[];
  canned: Canned[];
  me: string;
  canEdit: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState("");

  function saveMeta(nextAssignee: string | null, nextTags: TicketTag[]) {
    start(async () => {
      setError(null);
      const result = await setTicketMetaAction({ ticketId, assignedTo: nextAssignee, tags: nextTags });
      const err = errorOf(result);
      if (err) setError(err);
      else router.refresh();
    });
  }

  function addNote() {
    const body = note.trim();
    if (!body) return;
    start(async () => {
      setError(null);
      const result = await addTicketNoteAction({ ticketId, body });
      const err = errorOf(result);
      if (err) setError(err);
      else {
        setNote("");
        router.refresh();
      }
    });
  }

  return (
    <div className="staff-tools" aria-label="Interni alati podrške">
      <div className="row">
        <label className="sm" style={{ display: "flex", alignItems: "center", gap: 8 }}>
          Dodeljeno
          <select
            className="select"
            value={assignedTo ?? ""}
            disabled={!canEdit || pending}
            onChange={(e) => saveMeta(e.target.value || null, cleanTags(tags))}
          >
            <option value="">Niko</option>
            {admins.map((a) => (
              <option key={a.id} value={a.id}>
                {a.id === me ? `${a.name} (ja)` : a.name}
              </option>
            ))}
          </select>
        </label>
        {canEdit && assignedTo !== me ? (
          <button type="button" className="btn btn-o btn-sm" disabled={pending} onClick={() => saveMeta(me, cleanTags(tags))}>
            Preuzmi
          </button>
        ) : null}
        <span className="grow" />
        <span className="sm dim">Oznake:</span>
        {TICKET_TAGS.map((tag) => {
          const on = tags.includes(tag);
          return (
            <button
              key={tag}
              type="button"
              className={`btn btn-sm ${on ? "btn-primary" : "btn-o"}`}
              aria-pressed={on}
              disabled={!canEdit || pending}
              onClick={() => saveMeta(assignedTo, toggleTag(tags, tag))}
            >
              {TICKET_TAG_LABEL[tag]}
            </button>
          );
        })}
      </div>

      <div>
        <b className="sm">Interne beleške</b> <span className="xs dim">· korisnik ih ne vidi</span>
        <div style={{ display: "grid", gap: 8, marginTop: 8 }}>
          {notes.length === 0 ? <p className="xs dim">Nema beleški.</p> : null}
          {notes.map((n) => (
            <div key={n.id} className="staff-note">
              <small>
                {n.author} · {formatDateTime(n.at)}
              </small>
              {n.body}
            </div>
          ))}
          {canEdit ? (
            <div className="row" style={{ alignItems: "flex-start" }}>
              <textarea
                className="input"
                style={{ minHeight: 48, flex: 1 }}
                aria-label="Nova interna beleška"
                placeholder="Npr. proverio Paddle, čeka se povraćaj…"
                maxLength={2000}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
              <button type="button" className="btn btn-o btn-sm" disabled={pending || !note.trim()} onClick={addNote}>
                Dodaj belešku
              </button>
            </div>
          ) : null}
        </div>
      </div>

      {canEdit ? <CannedManager canned={canned} /> : null}
      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function cleanTags(tags: string[]): TicketTag[] {
  return tags.filter((t): t is TicketTag => (TICKET_TAGS as readonly string[]).includes(t));
}

function CannedManager({ canned }: { canned: Canned[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [editing, setEditing] = useState<Canned | null>(null);
  const [error, setError] = useState<string | null>(null);

  function save() {
    if (!editing) return;
    start(async () => {
      setError(null);
      const result = await saveCannedReplyAction({ id: editing.id || null, title: editing.title.trim(), body: editing.body.trim() });
      const err = errorOf(result);
      if (err) setError(err);
      else {
        setEditing(null);
        router.refresh();
      }
    });
  }

  function archive(id: string) {
    start(async () => {
      setError(null);
      const result = await archiveCannedReplyAction({ id });
      const err = errorOf(result);
      if (err) setError(err);
      else router.refresh();
    });
  }

  return (
    <details>
      <summary className="sm">Gotovi odgovori ({canned.length})</summary>
      <div style={{ display: "grid", gap: 8, marginTop: 8 }}>
        {canned.map((c) => (
          <div key={c.id} className="row">
            <b className="sm">{c.title}</b>
            <span className="xs dim" style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {c.body}
            </span>
            <button type="button" className="btn btn-o btn-sm" disabled={pending} onClick={() => setEditing({ ...c })}>
              Izmeni
            </button>
            <button type="button" className="btn btn-danger-o btn-sm" disabled={pending} onClick={() => archive(c.id)}>
              Ukloni
            </button>
          </div>
        ))}
        {editing ? (
          <div style={{ display: "grid", gap: 8 }}>
            <input
              className="input"
              aria-label="Naziv šablona"
              placeholder="Naziv (npr. Povraćaj novca)"
              maxLength={80}
              value={editing.title}
              onChange={(e) => setEditing({ ...editing, title: e.target.value })}
            />
            <textarea
              className="input"
              aria-label="Tekst šablona"
              placeholder="Tekst odgovora"
              maxLength={4000}
              value={editing.body}
              onChange={(e) => setEditing({ ...editing, body: e.target.value })}
            />
            <div className="row" style={{ justifyContent: "flex-end" }}>
              <button type="button" className="btn btn-o btn-sm" onClick={() => setEditing(null)}>
                Otkaži
              </button>
              <button type="button" className="btn btn-primary btn-sm" disabled={pending || !editing.title.trim() || !editing.body.trim()} onClick={save}>
                Sačuvaj šablon
              </button>
            </div>
          </div>
        ) : (
          <div>
            <button type="button" className="btn btn-o btn-sm" onClick={() => setEditing({ id: "", title: "", body: "" })}>
              + Novi šablon
            </button>
          </div>
        )}
        {error ? (
          <p className="form-error" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </details>
  );
}
