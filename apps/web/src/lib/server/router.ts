import * as hub from "./procedures/hub";

export const router = {
  status: hub.status,
  profiles: {
    list: hub.listProfiles,
    add: hub.addProfile,
    get: hub.getProfile,
    setDaily: hub.setDaily,
    refresh: hub.refreshProfile,
    remove: hub.removeProfile,
    discovered: hub.discoveredChannels,
  },
  posts: { viral: hub.viralPosts },
  formats: { board: hub.formatsBoard },
  topics: { list: hub.listTopics, save: hub.saveTopic, remove: hub.removeTopic },
  runs: { list: hub.listRuns, runNow: hub.runNow },
};

export type Router = typeof router;
