import { getActiveVenueIdAction } from "@/lib/workspace/actions";

/** Resolve the oldest venue in the verified active workspace. */
export async function getPrimaryVenueId(): Promise<string | null> {
  const result = await getActiveVenueIdAction();
  return "data" in result ? result.data.venueId : null;
}
