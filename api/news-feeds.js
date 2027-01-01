import {newsFeed} from "../src/news-feeds.js";

// Use the source and article descriptions already supplied by Wikimedia.
// Filter before Gemini selects games so the chosen topics stay in the edition.
const categories = {
  science: /\b(?:science|scientist|research|astronom\w*|spacecraft|satellite|rocket|planet|lunar|nasa|physics|chemistry|biology|robot\w*|computer\w*|software|technology|technological|artificial intelligence|AI|engineering|semiconductor\w*|telescope|innovation|species|fossil\w*|archaeolog\w*|wildlife|energy|solar|quantum)\b/i,
  sport: /\b(?:sport\w*|football|soccer|basketball|cricket|tennis|rugby|hockey|baseball|volleyball|golf|cycling|marathon|athletic\w*|olympic\w*|championship|tournament|premier league|world cup|grand slam|formula one|formula 1|motorsport|esports|boxing|wrestling|swimming|skiing|nba|nfl|nhl|fifa)\b/i,
  culture: /\b(?:film\w*|movie\w*|cinema|television|TV series|music\w*|song\w*|album\w*|band|theat\w*|dance\w*|literat\w*|novel\w*|book\w*|writer\w*|author\w*|museum\w*|art\b|artist\w*|festival\w*|fashion|comedy|entertainment|video game\w*|anime|comic\w*|celebration|tradition)\b/i,
};

export function selectTopics(topics, requested) {
  const feed=newsFeed(requested);
  const selected=topics.filter(item=>{
    if(feed==="mixed") return true;
    if(feed==="current" || feed==="trending") return item.source===feed;
    return categories[feed].test(item.topic+" "+(item.about ?? ""));
  });
  return [...new Map(selected.map(item=>[item.topic,item])).values()];
}
