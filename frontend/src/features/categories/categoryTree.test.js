import assert from "node:assert/strict";
import test from "node:test";
import { findCategoryPath, toIndentedList } from "./categoryTree.js";

test("the path leads from the root to the category", () => {
  const tree = [{ slug: "a", children: [{ slug: "b", children: [{ slug: "c", children: [] }] }] }, { slug: "d", children: [] }];
  assert.deepEqual(findCategoryPath(tree, "c").map((category) => category.slug), ["a", "b", "c"]);
  assert.deepEqual(findCategoryPath(tree, "d").map((category) => category.slug), ["d"]);
  assert.deepEqual(findCategoryPath(tree, "x"), []);
});

test("flat categories are listed under their parent", () => {
  const list = toIndentedList([{ _id: "1", parent: null }, { _id: "2", parent: null }, { _id: "3", parent: "1" }]);
  assert.deepEqual(list.map(({ _id, depth }) => [_id, depth]), [["1", 0], ["3", 1], ["2", 0]]);
  assert.deepEqual(list[0].siblings, ["1", "2"]);
});
