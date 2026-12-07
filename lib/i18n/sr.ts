/**
 * Serbian (Latin) UI dictionary, one module per section (lib/i18n/sr/*.ts).
 * All user-facing strings live here — do not hardcode UI text elsewhere.
 * Helper / secondary text must stay ≤ 60 characters.
 * Import as `import * as sr from "@/lib/i18n/sr"`: each page then bundles only the sections it reads.
 */
export { billingTiers } from "./sr/billingTiers";
export { app } from "./sr/app";
export { common } from "./sr/common";
export { listStates } from "./sr/listStates";
export { pwa } from "./sr/pwa";
export { legal } from "./sr/legal";
export { auth } from "./sr/auth";
export { settings } from "./sr/settings";
export { workspace } from "./sr/workspace";
export { billing } from "./sr/billing";
export { dashboard } from "./sr/dashboard";
export { onboarding } from "./sr/onboarding";
export { ingredients } from "./sr/ingredients";
export { create } from "./sr/create";
export { premium } from "./sr/premium";
export { recipes } from "./sr/recipes";
export { scaler } from "./sr/scaler";
export { shift } from "./sr/shift";
export { marketing } from "./sr/marketing";
export { ui } from "./sr/ui";
export { allergens } from "./sr/allergens";
export { exports } from "./sr/exports";
/** User-facing maintenance page (/odrzavanje). */
export { srMaintenance as maintenance } from "./sr-maintenance";
export { notFound } from "./sr/notFound";
