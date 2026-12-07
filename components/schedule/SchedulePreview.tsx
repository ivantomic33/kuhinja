import type { CSSProperties } from "react";
import { LogoMark } from "@/components/brand/LogoMark";
import { APP_NAME } from "@/lib/config/app";
import { shiftColors, type getSchedulePreview } from "@/lib/schedule/exports-preview";
import "./schedule-export.css";

function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  return `${parts[0]?.[0] ?? ""}${parts.length > 1 ? parts.at(-1)?.[0] ?? "" : ""}`.toUpperCase();
}

function shiftStyle(code: keyof typeof shiftColors): CSSProperties {
  const [background, border, text] = shiftColors[code];
  return { "--sp-bg": background, "--sp-border": border, "--sp-text": text } as CSSProperties;
}

export function SchedulePreview({ preview, titleId, titleAs: Title = "h3" }: {
  preview: ReturnType<typeof getSchedulePreview>;
  titleId: string;
  titleAs?: "h1" | "h3";
}) {
  return (
    <div className="r-share-prev">
      <div className="sp-head">
        <LogoMark className="size-9" />
        <div className="sp-heading">
          <Title className="sp-title" id={titleId}>{preview.title}</Title>
          <span>{preview.week}</span>
        </div>
        <span className="sp-brand">{APP_NAME}</span>
      </div>
      <div className="sp-scroll app-scroll" role="region" aria-labelledby={titleId} tabIndex={0}>
        <table className="sp-grid" aria-labelledby={titleId}>
          <thead>
            <tr>
              <th scope="col"><span className="sr-only">Zaposleni</span></th>
              {preview.days.map((day) => (
                <th key={day.date} scope="col" className={day.today ? "sp-today" : undefined} aria-current={day.today ? "date" : undefined}>
                  {day.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {preview.rows.map((row, index) => (
              <tr key={`${row.name}-${index}`}>
                <th scope="row" title={row.name}>
                  <span className="sp-person"><span className="sp-avatar" aria-hidden="true">{initials(row.name)}</span><span className="sp-name">{row.name}</span></span>
                </th>
                {row.cells.map((cell, day) => (
                  <td key={preview.days[day].date} data-code={cell?.code} data-today={preview.days[day].today || undefined}
                    style={cell ? shiftStyle(cell.code) : undefined}>
                    {cell ? <><span className="sr-only">{cell.label}</span><span aria-hidden="true">{cell.text}</span></> : null}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {preview.legend.length ? (
        <ul className="sp-legend" aria-label="Smene">
          {preview.legend.map((item) => (
            <li key={item.code} style={shiftStyle(item.code)}><i aria-hidden="true" />{item.name}<span>{item.time}</span></li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
