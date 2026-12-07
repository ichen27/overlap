// The teams a person can invite from. Slice OS tells an app's page about the firm at
// /__slice/organization; this reads the current semester's client teams out of it. Tested in
// tests/teams.test.mjs.

const isObject = (value) => typeof value === "object" && value !== null;
const byName = (a, b) => a.localeCompare(b, undefined, { sensitivity: "base" });

/**
 * One entry a project of the current semester: { id, label, people: [{ id, name }] }. `people`
 * leaves out the person asking and lists nobody twice. A team with nobody else on it is left
 * out. Anything that is not the shape Slice OS sends gives no teams.
 */
export function teamsFrom(organization, myId) {
  if (!isObject(organization) || !Array.isArray(organization.projects)) return [];
  const teams = [];
  for (const project of organization.projects) {
    if (!isObject(project) || !Array.isArray(project.team)) continue;
    if (organization.semester && project.semester !== organization.semester) continue;
    const people = new Map();
    for (const one of project.team) {
      if (!isObject(one) || typeof one.memberId !== "string" || !one.memberId) continue;
      if (one.memberId === myId || people.has(one.memberId)) continue;
      people.set(one.memberId, { id: one.memberId, name: typeof one.name === "string" ? one.name : "" });
    }
    if (people.size === 0) continue;
    teams.push({
      id: String(project.id ?? teams.length),
      label: (typeof project.client === "string" && project.client.trim()) || "A team",
      people: [...people.values()].sort((a, b) => byName(a.name, b.name)),
    });
  }
  return teams.sort((a, b) => byName(a.label, b.label));
}

/**
 * The people to invite: those ticked under the teams ticked, each once. `leftOut` holds the
 * people unticked, each as "team/person". `already` are IDs to skip, such as people already in
 * the schedule.
 */
export function chosenPeople(teams, teamsOn, leftOut, already = []) {
  const people = new Map();
  for (const team of teams) {
    if (!teamsOn.includes(team.id)) continue;
    for (const person of team.people)
      if (!leftOut.includes(`${team.id}/${person.id}`) && !already.includes(person.id)) people.set(person.id, person);
  }
  return [...people.values()];
}
