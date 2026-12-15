import { describe, expect, it } from "vitest";
import {
  DEFAULT_RITUAL_REMINDER,
  furthestRitualStep,
  nextRitualReminder,
  ritualReminderProblems,
  ritualStepBlocker,
  ritualTime,
  ritualWeekFor,
} from "./ritual";

const zone = "Australia/Melbourne";
const at = (local: string) => new Date(`${local}+11:00`);

describe("Friday Ritual timing", () => {
  it("reminds Friday 4:30pm by default", () => {
    expect(nextRitualReminder(at("2026-12-14T09:00:00"), DEFAULT_RITUAL_REMINDER, zone)).toEqual(at("2026-12-18T16:30:00"));
    expect(nextRitualReminder(at("2026-12-18T16:30:00"), DEFAULT_RITUAL_REMINDER, zone)).toEqual(at("2026-12-25T16:30:00"));
    expect(nextRitualReminder(at("2026-12-20T22:00:00"), { weekday: 7, time: "20:00" }, zone)).toEqual(at("2026-12-27T20:00:00"));
  });

  it("keeps the local time across daylight saving (ends 5 Apr 2027)", () => {
    expect(nextRitualReminder(at("2027-04-03T09:00:00"), DEFAULT_RITUAL_REMINDER, zone)).toEqual(new Date("2027-04-09T16:30:00+10:00"));
  });

  it("is Ritual time from the reminder until the week ends", () => {
    expect(ritualTime(at("2026-12-18T16:29:00"), DEFAULT_RITUAL_REMINDER, zone)).toBe(false);
    expect(ritualTime(at("2026-12-18T16:30:00"), DEFAULT_RITUAL_REMINDER, zone)).toBe(true);
    expect(ritualTime(at("2026-12-20T23:00:00"), DEFAULT_RITUAL_REMINDER, zone)).toBe(true);
    expect(ritualTime(at("2026-12-21T08:00:00"), DEFAULT_RITUAL_REMINDER, zone)).toBe(false);
  });

  it("plans the week after the one you're in", () => {
    expect(ritualWeekFor(at("2026-12-18T16:30:00"), zone)).toEqual({ start: at("2026-12-21T00:00:00"), end: at("2026-12-28T00:00:00") });
    expect(ritualWeekFor(at("2026-12-20T23:59:00"), zone).start).toEqual(at("2026-12-21T00:00:00"));
  });

  it("checks the reminder setting", () => {
    expect(ritualReminderProblems({ weekday: 5, time: "16:30" })).toEqual([]);
    expect(ritualReminderProblems({ weekday: 8 as never, time: "4:30pm" })).toHaveLength(2);
  });
});

describe("Friday Ritual steps", () => {
  it("won't move on until the Inbox is empty and the minimums are placed", () => {
    expect(ritualStepBlocker("inbox", { inboxCount: 3, minimumsMet: false })).toBe("3 things left in the Inbox.");
    expect(ritualStepBlocker("inbox", { inboxCount: 1, minimumsMet: false })).toBe("One thing left in the Inbox.");
    expect(ritualStepBlocker("review", { inboxCount: 3, minimumsMet: false })).toBeNull();
    expect(ritualStepBlocker("protect", { inboxCount: 0, minimumsMet: false })).toMatch(/Play and Time with Jesus/);
    expect(furthestRitualStep({ inboxCount: 2, minimumsMet: true })).toBe("inbox");
    expect(furthestRitualStep({ inboxCount: 0, minimumsMet: false })).toBe("protect");
    expect(furthestRitualStep({ inboxCount: 0, minimumsMet: true })).toBe("plan");
  });
});
