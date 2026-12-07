import { describe, expect, it } from "vitest";
import { filterDependentOptions, updateDependentFilterValues } from "./filter-options";

describe("filterDependentOptions", () => {
  const sections = [
    { value: "", label: "All sections" },
    { value: "section-1", label: "Form 1 · East", parentValues: { classLevelId: "form-1", branchId: "north", examId: ["exam-1", "exam-2"] } },
    { value: "section-2", label: "Form 1 · West", parentValues: { classLevelId: "form-1", branchId: "north", examId: ["exam-1"] } },
    { value: "section-3", label: "Form 2 · East", parentValues: { classLevelId: "form-2", branchId: "north", examId: ["exam-2"] } },
    { value: "section-4", label: "Form 1 · East", parentValues: { classLevelId: "form-1", branchId: "south", examId: ["exam-2"] } },
  ];

  it("shows all options while parent filters are unset", () => {
    expect(filterDependentOptions(sections, ["classLevelId", "branchId"], {})).toEqual(sections);
  });

  it("matches every selected parent and keeps the all-option", () => {
    expect(filterDependentOptions(sections, ["classLevelId", "branchId"], {
      classLevelId: "form-1",
      branchId: "north",
    }).map((option) => option.value)).toEqual(["", "section-1", "section-2"]);
  });

  it("supports options associated with multiple parent values", () => {
    expect(filterDependentOptions(sections, ["examId"], {
      examId: "exam-2",
    }).map((option) => option.value)).toEqual(["", "section-1", "section-3", "section-4"]);
  });

  it("clears invalid selections through the dependent filter chain", () => {
    const updated = updateDependentFilterValues(
      { classLevelId: "form-1", sectionId: "section-1", studentId: "student-1" },
      "classLevelId",
      "form-2",
      [
        {
          name: "sectionId",
          dependsOn: ["classLevelId"],
          options: sections,
        },
        {
          name: "studentId",
          dependsOn: ["sectionId"],
          options: [
            { value: "student-1", parentValues: { sectionId: "section-1" } },
            { value: "student-2", parentValues: { sectionId: "section-3" } },
          ],
        },
      ],
    );

    expect(updated).toEqual({ classLevelId: "form-2", sectionId: "", studentId: "" });
  });
});
