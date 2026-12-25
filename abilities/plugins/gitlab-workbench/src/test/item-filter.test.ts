import { describe, expect, it } from "vitest";
import { DEFAULT_ITEM_FILTER, extraFilterCount, parseSearch } from "../domain/item-filter";

describe("item search", () => {
    it("pulls author/label/assignee tokens out of the query", () => {
        expect(parseSearch("crash author:alice")).toEqual({ text: "crash", author: "alice", assignee: "", label: "" });
        expect(parseSearch("label:bug assignee:bob")).toEqual({ text: "", author: "", assignee: "bob", label: "bug" });
        expect(parseSearch("plain words here")).toEqual({ text: "plain words here", author: "", assignee: "", label: "" });
    });

    it("counts only the filters that narrow the list beyond type and state", () => {
        expect(extraFilterCount(DEFAULT_ITEM_FILTER)).toBe(0);
        expect(extraFilterCount({ ...DEFAULT_ITEM_FILTER, mine: true, labels: "bug" })).toBe(2);
        expect(extraFilterCount({ ...DEFAULT_ITEM_FILTER, orderBy: "created_at" })).toBe(1);
    });
});
