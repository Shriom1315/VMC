/**
 * Utilities for normalizing and deduplicating gauge names across master tables
 * (collapses minor spelling/case/punctuation variations such as
 * "Height Gauge" vs "Height Guage" or "THREE ANVIL MICROMETER" vs "Three Anvil Micrometer").
 */

export function normalizeGaugeKey(name: string): string {
  return (name || "")
    .toLowerCase()
    .replace(/guage/g, "gauge")
    .replace(/[^a-z0-9]/g, "")
    .trim();
}

export function dedupeGaugeNames(
  names: string[],
  preferredSet?: Set<string>
): { list: string[]; aliases: Record<string, string[]> } {
  const groups = new Map<string, Set<string>>();

  for (const raw of names) {
    const trimmed = (raw || "").trim();
    if (!trimmed) continue;
    const key = normalizeGaugeKey(trimmed);
    if (!key) continue;
    if (!groups.has(key)) groups.set(key, new Set<string>());
    groups.get(key)!.add(trimmed);
  }

  const scoreLabel = (label: string): number => {
    let score = 0;
    if (preferredSet?.has(label)) score += 10;
    if (!/guage/i.test(label)) score += 5;
    if (label !== label.toUpperCase()) score += 3;
    if (!label.endsWith(".")) score += 1;
    return score;
  };

  const aliases: Record<string, string[]> = {};
  const list: string[] = [];

  groups.forEach(variantSet => {
    const variants = Array.from(variantSet);
    variants.sort((a, b) => scoreLabel(b) - scoreLabel(a));
    const displayLabel = variants[0];
    list.push(displayLabel);
    aliases[displayLabel] = variants;
  });

  list.sort((a, b) => a.localeCompare(b));
  return { list, aliases };
}

