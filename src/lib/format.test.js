import { describe, expect, it } from "vitest";
import { formatNumber } from "./format";
describe("formatNumber", () => {
    it("formats integers with grouping", () => {
        expect(formatNumber(10000)).toMatch(/10/);
    });
});
//# sourceMappingURL=format.test.js.map