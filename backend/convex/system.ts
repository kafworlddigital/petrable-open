import { query } from "./_generated/server";
import { v } from "convex/values";
import { freeChain } from "./freeAi";

export const status = query({
  args: {},
  returns: v.object({
    webBuildsReady: v.boolean(),
    mobileBuildsReady: v.boolean(),
    voiceReady: v.boolean(),
    aiGatewayReady: v.boolean(),
  }),
  handler: async () => {
    // Configuration of the default route, without spending quota on a live probe.
    const aiGatewayReady = freeChain("balanced").length > 0;
    const compiler = process.env.KEITHABLE_MAC_WORKER_ENABLED === "1" ||
      Boolean(process.env.CHORUS_API_KEY?.trim() && process.env.CHORUS_USER_ID?.trim());
    return {
      webBuildsReady: aiGatewayReady && Boolean(process.env.DAYTONA_API_KEY?.trim()),
      mobileBuildsReady: aiGatewayReady && compiler,
      voiceReady: Boolean(process.env.GROQ_API_KEY?.trim()),
      aiGatewayReady,
    };
  },
});
