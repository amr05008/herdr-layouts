// Widths are layout pixels. Below 84px, scroll rather than shrink the targets.
export const TAB_GAP = 4;
export function tabWidth(width, count) {
  const n = Math.max(1, count);
  return Math.max(84, Math.min(230, Math.floor((width - TAB_GAP * (n - 1)) / n)));
}

export function tabTitle(title, named) {
  return named ? title : title.replace(/^π\s+-\s+(?=\S)/, "");
}
