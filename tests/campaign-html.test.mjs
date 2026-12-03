import assert from "node:assert/strict";
import test from "node:test";
import { campaignHtml } from "../lib/email/campaign-html.ts";

test("campaign text is escaped and split into paragraphs", () => {
  assert.equal(campaignHtml("Zdravo\nsvima\n\n<script>x</script> & \"'"), "<p>Zdravo<br>svima</p><p>&lt;script&gt;x&lt;/script&gt; &amp; &quot;&#39;</p>");
});
