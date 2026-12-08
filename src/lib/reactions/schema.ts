import { z } from "zod";
import { REACTION_KEYS } from "./index";

export const reactionToggleSchema = z.object({
  kind: z.enum(["media", "blog"]),
  id: z.uuid(),
  emoji: z.enum(REACTION_KEYS),
});
