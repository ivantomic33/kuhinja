"use client";

import { useEffect, useState } from "react";
import * as sr from "@/lib/i18n/sr";

const noticeKey = "treuplate.account-deletion-notice";

export function queueAccountDeletionNotice() {
  try {
    sessionStorage.setItem(noticeKey, "1");
  } catch {
    // A blocked browser store must not interrupt the redirect.
  }
}

export function AccountDeletionNotice() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      if (sessionStorage.getItem(noticeKey) === "1") {
        sessionStorage.removeItem(noticeKey);
        setVisible(true);
      }
    } catch {
      // The sign-in page still works when browser storage is unavailable.
    }

    function dismissOnRestore(event: PageTransitionEvent) {
      if (event.persisted) setVisible(false);
    }

    window.addEventListener("pageshow", dismissOnRestore);
    return () => window.removeEventListener("pageshow", dismissOnRestore);
  }, []);

  return (
    <div role="status">
      {visible ? (
        <p className="mb-4 rounded-lg border border-border bg-surface-2 px-4 py-3 text-sm text-text">
          {sr.auth.deleteAccountSuccess}
        </p>
      ) : null}
    </div>
  );
}
