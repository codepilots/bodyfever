// The news story behind a game, as a short label and headline for the screen.
/** A trending topic is not proof of an event, so the label never says more than we know. */
export function headlineOf({key,topic,summary=""}){
  if(key==="boss" || !topic) return null;
  const label=/^Trending on Wikipedia/.test(summary)?"TRENDING TODAY":/^From our archive/.test(summary)?"FROM OUR ARCHIVE":/^In the news/.test(summary)?"IN THE NEWS":"TODAY’S STORY";
  const text=topic.replace(/ \([^()]+\)$/,"").replace(/\.$/,"");
  return {label,text:text.length>110?text.slice(0,text.lastIndexOf(" ",107))+"…":text};
}
