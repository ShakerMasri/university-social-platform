import { describe, expect, it } from "vitest";
import { sortByName } from "./community-order";

const row = (name: string, id = name) => ({ id, name });
const names = (items: { name: string }[]) => items.map(item => item.name);

describe("community name order", () => {
  it("sorts mixed Arabic and English names for English readers: Latin first, case folded, digits by value", () => {
    expect(names(sortByName([row("هندسة"), row("physics"), row("Course 10"), row("برمجة"), row("course 2"), row("Algebra")], "en")))
      .toEqual(["Algebra", "course 2", "Course 10", "physics", "برمجة", "هندسة"]);
  });
  it("sorts mixed names for Arabic readers: Arabic letters in alphabetical order first", () => {
    expect(names(sortByName([row("Physics"), row("هندسة"), row("أحياء"), row("Algebra"), row("برمجة")], "ar")))
      .toEqual(["أحياء", "برمجة", "هندسة", "Algebra", "Physics"]);
  });
  it("keeps one order for equal names using the id, and does not change its input", () => {
    const input = [row("Same", "b"), row("same", "a"), row("Same", "c")];
    expect(sortByName(input, "en").map(item => item.id)).toEqual(["a", "b", "c"]);
    expect(input.map(item => item.id)).toEqual(["b", "a", "c"]);
  });
});
