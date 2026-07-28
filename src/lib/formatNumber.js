// ✅ toLocaleString() sans locale explicite insère un espace fine insécable (U+202F)
// comme séparateur de milliers sur ce système. Les polices standard de jsPDF (WinAnsi)
// ne supportent pas ce caractère et corrompent le texte du PDF autour de lui.
// On regroupe donc les milliers manuellement avec un espace ASCII normal.
export function formatAmount(amount) {
  if (!amount && amount !== 0) return '0';
  const num = Number(amount);
  return num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}
