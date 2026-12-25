import { describe, expect, it } from "vitest";
import { planWrite } from "../domain/write-actions";

describe("write plans", () => {
    it("targets issues when the scope says so", () => {
        const plan = planWrite({ kind: "close" }, { host: "gitlab.com", project: "group/proj", iid: 7, scope: "issue" });
        expect(plan.path).toContain("/issues/7");
        expect(plan.fields).toEqual({ state_event: "close" });
    });

    it("defaults to merge requests", () => {
        const plan = planWrite({ kind: "close" }, { host: "gitlab.com", project: "group/proj", iid: 7 });
        expect(plan.path).toContain("/merge_requests/7");
    });

    it("adds labels through the same endpoint", () => {
        const plan = planWrite({ kind: "add-labels", labels: "bug,needs-review" }, { host: "gitlab.com", project: "group/proj", iid: 7, scope: "issue" });
        expect(plan.method).toBe("PUT");
        expect(plan.fields).toEqual({ add_labels: "bug,needs-review" });
    });

    it("comments on an issue", () => {
        const plan = planWrite({ kind: "comment", body: "looks good" }, { host: "gitlab.com", project: "group/proj", iid: 7, scope: "issue" });
        expect(plan.path).toContain("/issues/7/notes");
        expect(plan.fields).toEqual({ body: "looks good" });
    });
});

describe("comment edits", () => {
    it("edits a note through PUT …/notes/:id", () => {
        const plan = planWrite({ kind: "update-note", noteId: 42, body: "fixed wording" }, { host: "gitlab.com", project: "group/proj", iid: 7 });
        expect(plan.method).toBe("PUT");
        expect(plan.path).toContain("/merge_requests/7/notes/42");
        expect(plan.fields).toEqual({ body: "fixed wording" });
    });

    it("deletes a note through DELETE …/notes/:id", () => {
        const plan = planWrite({ kind: "delete-note", noteId: 42 }, { host: "gitlab.com", project: "group/proj", iid: 7, scope: "issue" });
        expect(plan.method).toBe("DELETE");
        expect(plan.path).toContain("/issues/7/notes/42");
    });
});
