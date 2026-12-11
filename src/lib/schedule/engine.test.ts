import { describe, expect, it } from "vitest";
import {
  blocksForDate,
  computeDayState,
  findNextClassDay,
  formatClock,
  formatCountdown,
  formatDuration,
  isoWeekday,
  type ScheduleBlock,
  type ScheduleException,
} from "./engine";

const block = (over: Partial<ScheduleBlock>): ScheduleBlock => ({
  id: Math.random().toString(36).slice(2),
  weekday: 1,
  specificDate: null,
  startTime: "08:00",
  endTime: "08:50",
  kind: "class",
  title: "Clase",
  color: "#7C5CFF",
  teacher: null,
  room: null,
  ...over,
});

// Lunes 15 de marzo de 2027 (hora local)
const monday = (h: number, m: number, s = 0) => new Date(2027, 2, 15, h, m, s);

const week: ScheduleBlock[] = [
  block({ id: "mate", startTime: "08:00", endTime: "08:50", title: "Matemáticas" }),
  block({ id: "receso", startTime: "08:50", endTime: "09:10", kind: "break", title: "Receso" }),
  block({ id: "quim", startTime: "09:10", endTime: "10:00", title: "Química" }),
  block({ id: "ing", startTime: "11:00", endTime: "11:50", title: "Inglés" }),
  block({ id: "mar", weekday: 2, startTime: "07:00", endTime: "07:50", title: "Historia" }),
];

describe("computeDayState", () => {
  it("detecta la clase actual y calcula la cuenta regresiva real", () => {
    const st = computeDayState(monday(8, 25, 25), week, []);
    expect(st.phase).toBe("in_block");
    expect(st.current?.id).toBe("mate");
    expect(st.secondsToCurrentEnd).toBe(24 * 60 + 35); // 24:35
    expect(formatCountdown(st.secondsToCurrentEnd!)).toBe("24:35");
    expect(st.nextClass?.id).toBe("quim");
    expect(st.nextBlock?.id).toBe("receso");
  });

  it("marca clases terminadas y muestra el receso actual", () => {
    const st = computeDayState(monday(9, 0), week, []);
    expect(st.current?.kind).toBe("break");
    expect(st.blocks.find((b) => b.id === "mate")?.status).toBe("done");
    expect(st.classesDone).toBe(1);
    expect(st.classesTotal).toBe(3);
  });

  it("identifica huecos (hora libre) y cuánto falta para la siguiente", () => {
    const st = computeDayState(monday(10, 30), week, []);
    expect(st.phase).toBe("gap");
    expect(st.current).toBeNull();
    expect(st.nextClass?.id).toBe("ing");
    expect(st.secondsToNextStart).toBe(30 * 60);
  });

  it("antes de la primera y después de la última clase", () => {
    expect(computeDayState(monday(6, 0), week, []).phase).toBe("before");
    expect(computeDayState(monday(13, 0), week, []).phase).toBe("after");
  });

  it("el bloque termina exactamente en su hora de fin", () => {
    const st = computeDayState(monday(8, 50, 0), week, []);
    expect(st.blocks.find((b) => b.id === "mate")?.status).toBe("done");
    expect(st.current?.id).toBe("receso");
  });

  it("usa horarios distintos por día", () => {
    const tuesday = new Date(2027, 2, 16, 7, 10);
    const st = computeDayState(tuesday, week, []);
    expect(st.blocks.map((b) => b.id)).toEqual(["mar"]);
    expect(st.current?.id).toBe("mar");
  });

  it("respeta días sin clases", () => {
    const ex: ScheduleException[] = [{ date: "2027-03-15", kind: "no_classes", note: "Natalicio de Benito Juárez" }];
    const st = computeDayState(monday(8, 10), week, ex);
    expect(st.phase).toBe("day_off");
    expect(st.note).toBe("Natalicio de Benito Juárez");
    expect(st.blocks).toHaveLength(0);
  });

  it("usa el horario especial de una fecha en lugar del semanal", () => {
    const special = [...week, block({ id: "esp", weekday: null, specificDate: "2027-03-15", startTime: "08:00", endTime: "09:00", title: "Ceremonia" })];
    const st = computeDayState(monday(8, 30), special, []);
    expect(st.isSpecial).toBe(true);
    expect(st.blocks.map((b) => b.id)).toEqual(["esp"]);
  });

  it("día sin bloques registrados", () => {
    const sunday = new Date(2027, 2, 21, 10, 0);
    expect(isoWeekday(sunday)).toBe(7);
    expect(computeDayState(sunday, week, []).phase).toBe("no_blocks");
  });

  it("ordena bloques aunque vengan desordenados", () => {
    const { blocks } = blocksForDate(monday(0, 0), [...week].reverse(), []);
    expect(blocks.map((b) => b.id)).toEqual(["mate", "receso", "quim", "ing"]);
  });
});

describe("findNextClassDay", () => {
  it("encuentra el siguiente día con clases saltando días libres", () => {
    const ex: ScheduleException[] = [{ date: "2027-03-16", kind: "no_classes", note: null }];
    const next = findNextClassDay(monday(14, 0), week, ex);
    // Martes libre → siguiente lunes
    expect(next?.date.getDate()).toBe(22);
    expect(next?.first.id).toBe("mate");
  });
  it("regresa null si no hay clases", () => {
    expect(findNextClassDay(monday(14, 0), [], [])).toBeNull();
  });
});

describe("formatos", () => {
  it("formatea relojes y duraciones", () => {
    expect(formatClock("08:00:00")).toBe("8:00 AM");
    expect(formatClock("12:30")).toBe("12:30 PM");
    expect(formatClock("00:15")).toBe("12:15 AM");
    expect(formatCountdown(3725)).toBe("1:02:05");
    expect(formatDuration(50)).toBe("50 min");
    expect(formatDuration(90)).toBe("1 h 30 min");
  });
});

describe("avisos del grupo", () => {
  const absent = { id: "a", date: "2027-03-15", kind: "teacher_absent" as const, startTime: "09:10", endTime: "10:00", title: "Química" };
  const early = { id: "e", date: "2027-03-15", kind: "early_dismissal" as const, startTime: "09:30", endTime: null, title: null };

  it("el profe no vino: la clase no cuenta y se muestra como hora libre", () => {
    const s = computeDayState(monday(9, 20), week, [], [absent]);
    expect(s.current).toBeNull();
    expect(s.phase).toBe("gap");
    expect(s.cancelledNow?.id).toBe("quim");
    expect(s.nextBlock?.id).toBe("ing");
    expect(s.classesTotal).toBe(2);
    expect(s.blocks.find((b) => b.id === "quim")?.cancelled).toBe("teacher_absent");
  });

  it("nos dejan ir antes: corta la clase en curso y cancela las siguientes", () => {
    const s = computeDayState(monday(9, 15), week, [], [early]);
    expect(s.current?.id).toBe("quim");
    expect(s.current?.endTime).toBe("09:30");
    expect(s.secondsToCurrentEnd).toBe(15 * 60);
    expect(s.blocks.find((b) => b.id === "ing")?.cancelled).toBe("early_dismissal");
    expect(s.dismissalTime).toBe("09:30");
  });

  it("después de la hora de salida, el día queda como 'ya se pueden ir'", () => {
    expect(computeDayState(monday(9, 31), week, [], [early]).phase).toBe("dismissed");
  });

  it("si cancelan todo el día antes de empezar, también es 'dismissed'", () => {
    const all = { ...early, startTime: "07:00" };
    expect(computeDayState(monday(6, 0), week, [], [all]).phase).toBe("dismissed");
  });

  it("los avisos de otro día no afectan", () => {
    const s = computeDayState(monday(9, 20), week, [], [{ ...absent, date: "2027-03-16" }]);
    expect(s.current?.id).toBe("quim");
  });

  it("la próxima clase salta las canceladas de días siguientes", () => {
    const tue = { id: "t", date: "2027-03-16", kind: "early_dismissal" as const, startTime: "06:00", endTime: null, title: null };
    const next = findNextClassDay(monday(12, 0), week, [], 14, [tue]);
    expect(next?.first.id).toBe("mate");
    expect(next?.date.getDate()).toBe(22);
  });
});
