// Words and addresses more than one screen uses.

/** What joining a schedule shows to whom. Said wherever someone is asked to join. */
export const JOIN_MEANS = "Everyone in this schedule will see when you are busy and free, every week, and never why.";

export const scheduleAddress = (id) => `/schedule?id=${encodeURIComponent(id)}`;
export const joinAddress = (link) => `/join?t=${encodeURIComponent(link)}`;

/** "1 person", "5 people". */
export const peopleCount = (count) => `${count} ${count === 1 ? "person" : "people"}`;
