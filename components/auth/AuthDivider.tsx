import * as sr from "@/lib/i18n/sr";

export function AuthDivider() {
  return (
    <div className="flex items-center gap-3 py-1" aria-hidden="true">
      <div className="landing-rule flex-1" />
      <span className="text-xs font-semibold uppercase tracking-[0.12em] text-text-3">
        {sr.common.or}
      </span>
      <div className="landing-rule flex-1" />
    </div>
  );
}
