import { describe, expect, it } from "vitest";
import { FOODS, NUTRIENTS } from "../src/model/foods";
import { planMeal } from "../src/model/model";
import {
  CUSTOM_FOODS_KEY,
  loadCustomFoods,
  parseCustomFood,
  renderCustomFoodList,
  saveCustomFoods,
  type CustomFoodForm,
} from "../src/ui/customFoods";

const good: CustomFoodForm = {
  name: "Protein shake",
  serving: "1 scoop",
  price: "1.20",
  diet: "vegetarian",
  calories: "120",
  protein: "24",
};
const mem = (init?: string) => {
  const m = new Map<string, string>();
  if (init !== undefined) m.set(CUSTOM_FOODS_KEY, init);
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
  };
};

describe("parseCustomFood", () => {
  it("accepts a valid food, blank nutrients become 0", () => {
    const r = parseCustomFood(good);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.food.id).toBe("custom:protein-shake");
    expect(r.food.nutrients.protein).toBe(24);
    expect(r.food.nutrients.fat).toBe(0);
    expect(Object.keys(r.food.nutrients)).toEqual([...NUTRIENTS]);
  });
  it("reports per-field errors", () => {
    const r = parseCustomFood({
      ...good,
      name: " ",
      price: "0",
      fat: "-1",
      diet: "x",
    });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(Object.keys(r.errors).sort()).toEqual([
      "diet",
      "fat",
      "name",
      "price",
    ]);
  });
  it("makes ids unique", () => {
    const r = parseCustomFood(good, ["custom:protein-shake"]);
    expect(r.ok && r.food.id).toBe("custom:protein-shake-2");
  });
});

describe("storage", () => {
  it("round-trips foods", () => {
    const r = parseCustomFood(good);
    if (!r.ok) throw new Error("parse failed");
    const s = mem();
    expect(saveCustomFoods(s, [r.food])).toBe(true);
    expect(loadCustomFoods(s)).toEqual([r.food]);
  });
  it("survives corrupt data", () => {
    expect(loadCustomFoods(mem("{not json"))).toEqual([]);
    expect(loadCustomFoods(mem('{"a":1}'))).toEqual([]);
    const bad = JSON.stringify([
      null,
      5,
      { name: "", price: -1 },
      { name: "ok", price: 1, diet: "vegan", nutrients: { protein: "x" } },
    ]);
    expect(loadCustomFoods(mem(bad))).toEqual([]);
  });
  it("reports a failing storage", () => {
    const full = {
      getItem: () => null,
      setItem: () => {
        throw new Error("quota");
      },
    };
    expect(saveCustomFoods(full, [])).toBe(false);
  });
  it("escapes names in the list", () => {
    const r = parseCustomFood({ ...good, name: "<img src=x>" });
    if (!r.ok) throw new Error("parse failed");
    expect(renderCustomFoodList([r.food])).not.toContain("<img");
  });
});

describe("custom foods in the solver", () => {
  it("a cheap custom food gets used", () => {
    const r = parseCustomFood({ ...good, price: "0.01", protein: "50" });
    if (!r.ok) throw new Error("parse failed");
    const res = planMeal([...FOODS, r.food], { protein: { min: 100 } });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.plan.lines.some((l) => l.food.id === r.food.id)).toBe(true);
  });
});
