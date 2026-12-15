export function exploreHead(title: string, description: string) {
  return {
    meta: [
      { title: `${title} | TOLIV` },
      { name: "description", content: description },
      { property: "og:title", content: `${title} | TOLIV` },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  };
}
