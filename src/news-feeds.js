// Shared allowlist for the browser, daily API and speech API.
export const NEWS_FEEDS = {
  mixed: "Mixed news",
  current: "Current events",
  trending: "Trending on Wikipedia",
  science: "Science & technology",
  sport: "Sport",
  culture: "Culture & entertainment",
};

export function newsFeed(value) {
  return typeof value==="string" && Object.hasOwn(NEWS_FEEDS,value) ? value : "mixed";
}
