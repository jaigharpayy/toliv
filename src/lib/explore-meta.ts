export function exploreHead(title: string, description: string) {
  return { meta: [
    { title: `${title} | xplore by Gharpayy` },
    { name: 'description', content: description },
    { property: 'og:title', content: `${title} | xplore by Gharpayy` },
    { property: 'og:description', content: description },
    { property: 'og:type', content: 'website' },
    { name: 'twitter:card', content: 'summary_large_image' },
  ] };
}