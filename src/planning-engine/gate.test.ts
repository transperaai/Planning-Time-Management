import { describe, expect, it } from "vitest";
import { DEFAULT_BOUNDARIES } from "./boundaries";
import { DEFAULT_CAPACITY } from "./capacity";
import { capacityGate, dailyCapacity, type Commitment, type DayCapacity } from "./gate";

const at = (local: string) => new Date(`${local}+11:00`);

// Mon 14 – Fri 18 Dec 2026, 4h a day plannable; weekend 0.
const week: DayCapacity[] = [
  { date: "2026-12-14", minutes: 240 },
  { date: "2026-12-15", minutes: 240 },
  { date: "2026-12-16", minutes: 240 },
  { date: "2026-12-17", minutes: 240 },
  { date: "2026-12-18", minutes: 240 },
  { date: "2026-12-19", minutes: 0 },
  { date: "2026-12-20", minutes: 0 },
  { date: "2026-12-21", minutes: 240 },
  { date: "2026-12-22", minutes: 240 },
];
const promised = (id: string, minutes: number, date: string, kind: Commitment["kind"] = "ready"): Commitment => ({ id, title: id, minutes, date, kind });

describe("capacityGate", () => {
  it("fits: accepted as is", () => {
    const gate = capacityGate({ needMinutes: 180, dueDate: "2026-12-15", dueKind: "soft", days: week, commitments: [promised("a", 120, "2026-12-14")] });
    expect(gate).toMatchObject({ fits: true, needMinutes: 180, freeMinutes: 360, shortMinutes: 0, pushTo: null, dropCandidates: [] });
  });

  it("doesn't fit: shows the shortfall, what could be dropped, and the earliest date that fits", () => {
    const commitments = [promised("newsletter", 270, "2026-12-15", "scheduled"), promised("later", 600, "2026-12-21"), promised("small", 60, "2026-12-14")];
    const gate = capacityGate({ needMinutes: 180, dueDate: "2026-12-15", dueKind: "soft", days: week, commitments });
    expect(gate).toMatchObject({ fits: false, freeMinutes: 150, shortMinutes: 30, hard: false });
    expect(gate.dropCandidates.map((c) => c.id)).toEqual(["newsletter", "small"]);
    // Wed adds 240 → 390 free by Wed.
    expect(gate.pushTo).toBe("2026-12-16");
  });

  it("won't break a later promise to make room now", () => {
    // Mon alone has 240 free, but 900m is promised by Thu and only 960 exist by then.
    const commitments = [promised("big", 900, "2026-12-17")];
    const gate = capacityGate({ needMinutes: 180, dueDate: "2026-12-14", dueKind: "soft", days: week, commitments });
    expect(gate).toMatchObject({ fits: false, freeMinutes: 60, shortMinutes: 120 });
    expect(gate.dropCandidates.map((c) => c.id)).toEqual(["big"]);
    // Fri adds 240: 1200 − 900 = 300 by Fri, and no later promise is squeezed.
    expect(gate.pushTo).toBe("2026-12-18");
  });

  it("ignores later dates that are already over-promised", () => {
    const commitments = [promised("impossible", 5000, "2026-12-22")];
    expect(capacityGate({ needMinutes: 180, dueDate: "2026-12-14", dueKind: "soft", days: week, commitments }).fits).toBe(true);
  });

  it("hard dates can't be pushed", () => {
    const gate = capacityGate({ needMinutes: 180, dueDate: "2026-12-14", dueKind: "hard", days: week, commitments: [promised("x", 200, "2026-12-14")] });
    expect(gate).toMatchObject({ fits: false, hard: true, pushTo: null, freeMinutes: 40, shortMinutes: 140 });
    expect(gate.dropCandidates).toHaveLength(1);
  });

  it("an over-promised past never makes free time negative", () => {
    const gate = capacityGate({ needMinutes: 30, dueDate: "2026-12-14", dueKind: "soft", days: week, commitments: [promised("x", 500, "2026-12-14")] });
    expect(gate).toMatchObject({ fits: false, freeMinutes: 0, shortMinutes: 30 });
  });

  it("no push date when nothing in range fits", () => {
    const gate = capacityGate({ needMinutes: 180, dueDate: "2026-12-21", dueKind: "soft", days: week, commitments: [promised("x", 2000, "2026-12-14")] });
    expect(gate.pushTo).toBeNull();
  });
});

describe("dailyCapacity", () => {
  it("is min(Focus, free work time) less the weekly buffer, from now", () => {
    const days = dailyCapacity({
      boundaries: DEFAULT_BOUNDARIES,
      settings: DEFAULT_CAPACITY,
      busy: [{ start: at("2026-12-16T09:30:00"), end: at("2026-12-16T15:30:00") }],
      now: at("2026-12-15T15:30:00"),
      until: "2026-12-19",
    });
    expect(days).toEqual([
      { date: "2026-12-15", minutes: 108 }, // 2h left today × 0.9
      { date: "2026-12-16", minutes: 108 }, // 2h free after meetings × 0.9
      { date: "2026-12-17", minutes: 270 }, // 5h Focus × 0.9
      { date: "2026-12-18", minutes: 270 },
      { date: "2026-12-19", minutes: 0 }, // Saturday
    ]);
  });
});
