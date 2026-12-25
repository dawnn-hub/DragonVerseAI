const itemName = (name: string) =>
  name.trim().toLowerCase().replace(/[()_-]/g, " ").replace(/\s+/g, " ").trim();

export const isAntitoxin = (name: string) => /^antitoxin(?: vial)?$/.test(itemName(name));

type AntitoxinItem={name:string;quantity?:number;isConsumable?:boolean};

export function availableAntitoxin(items: unknown): AntitoxinItem | undefined {
  return Array.isArray(items) ? items.find(item =>
    typeof item?.name === "string" && isAntitoxin(item.name) &&
    item.isConsumable !== false && Number.isSafeInteger(item.quantity ?? 1) && (item.quantity ?? 1) > 0
  ) : undefined;
}
