// The teams a person can invite from, read out of what Slice OS says about the firm.
import assert from "node:assert/strict";
import { test } from "node:test";
import { teamsFrom } from "../app/parts/teams.js";

const four = [
  { memberId: "m-ana", name: "Ana", role: "consultant" },
  { memberId: "m-ben", name: "Ben", role: "consultant" },
  { memberId: "m-cy", name: "Cy", role: "consultant" },
  { memberId: "m-dee", name: "Dee", role: "consultant" },
];
const firm = (projects, semester = "Fall 2026") => ({ semester, positionNames: {}, roleNames: {}, positions: [], projects });

test("the preview's firm, as Ana, is one team of the three others", () => {
  const teams = teamsFrom(firm([{ id: "p1", client: "Example client", semester: "Fall 2026", team: four }]), "m-ana");
  assert.deepEqual(teams, [
    {
      id: "p1",
      label: "Example client",
      people: [
        { id: "m-ben", name: "Ben" },
        { id: "m-cy", name: "Cy" },
        { id: "m-dee", name: "Dee" },
      ],
    },
  ]);
});

test("a project of another semester is left out", () => {
  const teams = teamsFrom(
    firm([
      { id: "old", client: "Last spring", semester: "Spring 2026", team: four },
      { id: "now", client: "This fall", semester: "Fall 2026", team: four },
    ]),
    "m-ana",
  );
  assert.deepEqual(teams.map((team) => team.label), ["This fall"]);
});

test("a person on a team twice is listed once, and people are in order of name", () => {
  const team = [
    { memberId: "m-zoe", name: "zoe", role: "lead" },
    { memberId: "m-ben", name: "Ben", role: "consultant" },
    { memberId: "m-ben", name: "Ben", role: "lead" },
    { memberId: "m-ana", name: "Ana", role: "lead" },
  ];
  const [only] = teamsFrom(firm([{ id: "p1", client: "Client", semester: "Fall 2026", team }]), "m-ana");
  assert.deepEqual(only.people, [
    { id: "m-ben", name: "Ben" },
    { id: "m-zoe", name: "zoe" },
  ]);
});

test("a team with nobody else on it is left out, and teams are in order of name", () => {
  const teams = teamsFrom(
    firm([
      { id: "solo", client: "Solo", semester: "Fall 2026", team: [four[0]] },
      { id: "b", client: "Birch", semester: "Fall 2026", team: four },
      { id: "a", client: "Alder", semester: "Fall 2026", team: four },
    ]),
    "m-ana",
  );
  assert.deepEqual(teams.map((team) => team.label), ["Alder", "Birch"]);
});

test("anything that is not a firm gives no teams", () => {
  for (const nothing of [null, undefined, {}, "firm", firm([]), firm(null), { projects: [null, 5, { id: "p", team: "x" }] }])
    assert.deepEqual(teamsFrom(nothing, "m-ana"), []);
  // A team member with no ID is skipped; one with no name is kept under an empty name.
  const team = [{ name: "Nobody" }, { memberId: "m-x" }, null];
  assert.deepEqual(teamsFrom(firm([{ id: "p1", client: "", semester: "Fall 2026", team }]), "m-ana"), [
    { id: "p1", label: "A team", people: [{ id: "m-x", name: "" }] },
  ]);
});
