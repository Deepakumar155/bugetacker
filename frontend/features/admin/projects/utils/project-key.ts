export function suggestProjectKey(name: string): string {
  const words = name.trim().split(/[^A-Za-z0-9]+/).filter(Boolean);
  if (words.length === 0) return '';
  const letters = words.length === 1 ? words[0].slice(0, 4) : words.slice(0, 5).map((w) => w[0]).join('');
  const key = letters.toUpperCase();
  return /^[A-Z]/.test(key) ? key : `P${key}`.slice(0, 10);
}