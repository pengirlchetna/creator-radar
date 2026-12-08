// One-off: label every stored post that has no format yet.
import { classifyPosts, unlabelledIds } from "../src/lib/server/classify";
let total = 0;
for (;;) {
  const ids = await unlabelledIds(300);
  if (!ids.length) break;
  total += await classifyPosts(ids);
  console.log(total);
  if (total > 4000) break;
}
console.log("labelled", total);
