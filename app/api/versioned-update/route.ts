import { z } from "zod";
import {
  updateIngredientVersionedAction,
  updateRecipeVersionedAction,
} from "@/lib/domain/versioned-update";
import { actionError } from "@/lib/server/action";
import { actionHttpStatus, readJsonBody, requireApiUser, withApiErrors } from "@/lib/server/api";
import { assertAppOrigin } from "@/lib/security/origin";

const requestSchema = z.object({
  resource: z.enum(["ingredients", "recipes"]),
  input: z.unknown(),
}).strict();

async function handlePATCH(request: Request) {
  if (!assertAppOrigin(request)) {
    return Response.json(actionError("FORBIDDEN", "Forbidden."), { status: 403 });
  }

  const auth = await requireApiUser();
  if ("error" in auth) return Response.json(auth, { status: actionHttpStatus(auth.error) });
  const body = await readJsonBody(request);
  if ("response" in body) return body.response;
  const parsed = requestSchema.safeParse(body.data);
  if (!parsed.success) {
    return Response.json(actionError("VALIDATION_ERROR", "Invalid input."), { status: 400 });
  }

  const { resource, input } = parsed.data;
  const result = resource === "ingredients"
    ? await updateIngredientVersionedAction(auth, input)
    : await updateRecipeVersionedAction(auth, input);

  if ("data" in result) return Response.json(result);
  const status = actionHttpStatus(result.error);
  return Response.json(result, { status });
}

export const PATCH = withApiErrors(handlePATCH);
