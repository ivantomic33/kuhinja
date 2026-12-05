// Send-once loop for marketing campaigns; storage and mail are injected so
// tests/campaign-send.test.mjs can drive it without Supabase or Resend.

export type CampaignSendSteps<R extends { userId: string }> = {
  /** Records the recipient for this campaign; false when already claimed (sent or in flight). */
  claim: (recipient: R) => Promise<boolean>;
  /** Removes the claim after a failed send so a retry includes the recipient again. */
  release: (recipient: R) => Promise<unknown>;
  send: (recipient: R) => Promise<boolean>;
};

export async function sendOncePerRecipient<R extends { userId: string }>(
  recipients: Iterable<R>,
  steps: CampaignSendSteps<R>,
): Promise<{ sent: number; failed: number; skipped: number }> {
  let sent = 0;
  let failed = 0;
  let skipped = 0;
  for (const recipient of recipients) {
    // Claim before sending: a parallel run or a retry cannot mail the same user twice.
    if (!(await steps.claim(recipient))) {
      skipped += 1;
      continue;
    }
    if (await steps.send(recipient)) {
      sent += 1;
    } else {
      failed += 1;
      await steps.release(recipient);
    }
  }
  return { sent, failed, skipped };
}
