// Resolve a proposal on demand. Runtime games use a smaller set of playable rules.
export function proposal(data, exercise, id) {
  const book = data["nhs-minigames"];
  const move = book.exercises[exercise];
  const theme = data["news-themes"][id];
  const actor = data.characters[theme.character].name;
  const index = (book.themes.indexOf(id) + move.modifierOffset) % book.modifiers.length;
  const modifier = book.modifiers[index];
  const goal = data.modifiers[modifier].replace("{character}", actor.replace(/^an? /, ""));
  return {
    name: `${theme.name} — ${move.title} (${modifier})`,
    description: [move.action.replace("{actor}", actor), goal, theme.comic_angle].join(". ") + ".",
    news_theme_id: id,
  };
}
