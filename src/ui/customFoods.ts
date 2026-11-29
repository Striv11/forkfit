import {
  NUTRIENTS,
  NUTRIENT_UNITS,
  type Diet,
  type Food,
} from "../model/foods";
import { esc } from "./view";

export const CUSTOM_FOODS_KEY = "forkfit-custom-foods";
export const MAX_CUSTOM_FOODS = 50;

/** Raw text from the "add a food" form. Nutrient keys match NUTRIENTS. */
export interface CustomFoodForm {
  name: string;
  serving: string;
  price: string;
  diet: string;
  [nutrient: string]: string;
}

export type CustomFoodResult =
  { ok: true; food: Food } | { ok: false; errors: Record<string, string> };

const DIETS: Diet[] = ["vegan", "vegetarian", "omnivore"];

/** Validates the form; blank nutrients count as 0. Ids are prefixed `custom:`. */
export function parseCustomFood(
  v: CustomFoodForm,
  existingIds: string[] = [],
): CustomFoodResult {
  const errors: Record<string, string> = {};
  const name = (v.name ?? "").trim().slice(0, 60);
  if (!name) errors.name = "Give the food a name.";
  const priceRaw = (v.price ?? "").trim();
  const price = Number(priceRaw);
  if (priceRaw === "" || !Number.isFinite(price) || price <= 0)
    errors.price = "Price per serving must be a number above 0.";
  const diet = DIETS.find((d) => d === v.diet);
  if (!diet) errors.diet = "Choose a diet.";
  const nutrients = {} as Food["nutrients"];
  for (const n of NUTRIENTS) {
    const raw = (v[n] ?? "").trim();
    const x = raw === "" ? 0 : Number(raw);
    if (!Number.isFinite(x) || x < 0)
      errors[n] = `Must be a number, 0 or more (${NUTRIENT_UNITS[n]}).`;
    nutrients[n] = x;
  }
  if (Object.keys(errors).length > 0 || !diet) return { ok: false, errors };
  const slug =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "food";
  let id = `custom:${slug}`;
  for (let i = 2; existingIds.includes(id); i++) id = `custom:${slug}-${i}`;
  return {
    ok: true,
    food: {
      id,
      name,
      serving: (v.serving ?? "").trim().slice(0, 60) || "1 serving",
      price,
      diet,
      nutrients,
    },
  };
}

/** Checks one untrusted stored value; returns null if it is not a valid food. */
function revive(raw: unknown): Food | null {
  if (typeof raw !== "object" || raw === null) return null;
  const r = raw as Record<string, unknown>;
  const form: CustomFoodForm = {
    name: String(r.name ?? ""),
    serving: String(r.serving ?? ""),
    price: String(r.price ?? ""),
    diet: String(r.diet ?? ""),
  };
  const n = (
    typeof r.nutrients === "object" && r.nutrients !== null ? r.nutrients : {}
  ) as Record<string, unknown>;
  for (const k of NUTRIENTS) form[k] = n[k] === undefined ? "" : String(n[k]);
  const res = parseCustomFood(form);
  if (!res.ok) return null;
  return typeof r.id === "string" && r.id.startsWith("custom:")
    ? { ...res.food, id: r.id }
    : res.food;
}

type StorageLike = Pick<Storage, "getItem" | "setItem">;

/** Loads saved foods, silently dropping corrupt entries and duplicate ids. */
export function loadCustomFoods(storage: StorageLike): Food[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(storage.getItem(CUSTOM_FOODS_KEY) ?? "[]");
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const seen = new Set<string>();
  const out: Food[] = [];
  for (const item of parsed.slice(0, MAX_CUSTOM_FOODS)) {
    const f = revive(item);
    if (f && !seen.has(f.id)) {
      seen.add(f.id);
      out.push(f);
    }
  }
  return out;
}

/** Saves foods; returns false if storage is full or unavailable. */
export function saveCustomFoods(storage: StorageLike, foods: Food[]): boolean {
  try {
    storage.setItem(CUSTOM_FOODS_KEY, JSON.stringify(foods));
    return true;
  } catch {
    return false;
  }
}

export function renderCustomFoodList(foods: Food[]): string {
  if (foods.length === 0)
    return `<p>No custom foods yet. Added foods are saved on this device only.</p>`;
  return `<ul class="custom-list">${foods
    .map(
      (f) =>
        `<li><span>${esc(f.name)} <small>(${esc(f.serving)}, $${f.price.toFixed(2)})</small></span>
        <button type="button" data-remove="${esc(f.id)}" aria-label="Delete ${esc(f.name)}">Delete</button></li>`,
    )
    .join("")}</ul>`;
}

export function renderCustomFoodForm(): string {
  return `<details id="custom-foods"><summary>Custom foods</summary>
    <div id="custom-list"></div>
    <form id="custom-form" novalidate>
      <label>Name<input name="name" /><span class="field-error" id="cerr-name"></span></label>
      <label>Serving<input name="serving" placeholder="1 cup" /></label>
      <label>Price per serving ($)<input name="price" inputmode="decimal" /><span class="field-error" id="cerr-price"></span></label>
      <label>Diet<select name="diet"><option value="vegan">Vegan</option>
        <option value="vegetarian">Vegetarian</option><option value="omnivore">Contains meat/fish</option></select></label>
      ${NUTRIENTS.map(
        (n) =>
          `<label>${n} (${NUTRIENT_UNITS[n]})<input name="${n}" inputmode="decimal" /><span class="field-error" id="cerr-${n}"></span></label>`,
      ).join("")}
      <button type="submit">Add food</button>
    </form></details>`;
}
