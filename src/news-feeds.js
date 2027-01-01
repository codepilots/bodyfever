// Shared allowlist for the browser, daily API and speech API.
export const NEWS_FEEDS = {
  mixed: "Mixed news",
  world: "World & oddities",
  culture: "Culture & entertainment",
  sport: "Sport",
  science: "Science & nature",
};

export function newsFeed(value) {
  return typeof value==="string" && Object.hasOwn(NEWS_FEEDS,value) ? value : "mixed";
}
