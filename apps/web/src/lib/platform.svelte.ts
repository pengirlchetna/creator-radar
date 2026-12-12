import { browser } from "$app/environment";

export type Platform = "x" | "ig" | "yt";

/** Which network every page shows. Kept in localStorage so a reload stays put. */
export const plat = $state<{ p: Platform }>({
  p: (browser && (["ig", "yt"] as const).find((v) => v === localStorage.getItem("platform"))) || "x",
});

export function setPlatform(p: Platform) {
  plat.p = p;
  if (browser) localStorage.setItem("platform", p);
}

export const NET = {
  x: {
    name: "X",
    profileUrl: (name: string) => `https://x.com/${name}`,
    replies: "replies",
    reposts: "reposts",
  },
  ig: {
    name: "Instagram",
    profileUrl: (name: string) => `https://www.instagram.com/${name}/`,
    replies: "comments",
    reposts: "shares",
  },
  yt: {
    name: "YouTube",
    profileUrl: (name: string) => (/^UC[\w-]{22}$/.test(name) ? `https://www.youtube.com/channel/${name}` : `https://www.youtube.com/@${name}`),
    replies: "comments",
    reposts: "shares",
  },
} as const;

/** The network a stored key belongs to: Instagram keys start with "ig:", YouTube keys with "yt:". */
export const platformOf = (key: string): Platform => (key.startsWith("ig:") ? "ig" : key.startsWith("yt:") ? "yt" : "x");
