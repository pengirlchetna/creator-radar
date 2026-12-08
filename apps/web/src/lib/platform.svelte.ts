import { browser } from "$app/environment";

export type Platform = "x" | "ig";

/** Which network every page shows. Kept in localStorage so a reload stays put. */
export const plat = $state<{ p: Platform }>({
  p: browser && localStorage.getItem("platform") === "ig" ? "ig" : "x",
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
} as const;

/** The network a stored key belongs to: Instagram keys start with "ig:". */
export const platformOf = (key: string): Platform => (key.startsWith("ig:") ? "ig" : "x");
