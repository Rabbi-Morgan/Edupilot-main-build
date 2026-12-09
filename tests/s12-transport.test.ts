// S12 transport. Plan acceptance: "assigning a pupil to Zone B adds the Zone B fee to the next
// invoice". Also: seats (warnings, a full bus refuses), drivers from staff records, zone fees
// hidden from the Administrator's powers, the mid-term rule, the Accountant's mid-term lines,
// the parent's view, permissions on the server, and tenant isolation for the seven new tables.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import {
  auditLog,
  busCrew,
  classArms,
  invoiceLines,
  invoices,
  routeStops,
  routes,
  terms,
  transportAssignments,
  transportChanges,
  transportZones,
  vehicles,
} from "@/db/schema";
import { withSchool } from "@/db/tenant";
import { issueInvoices } from "@/features/fees/invoices";
import { saveFeeItem } from "@/features/fees/items";
import { ForbiddenError, type Actor } from "@/features/permissions/actor";
import { getParentProfile } from "@/features/portal/account";
import { createPupil } from "@/features/pupils/pupils";
import { createClass } from "@/features/setup/classes";
import { createSession, openTerm } from "@/features/setup/terms";
import { createStaff } from "@/features/staff/service";
import { seesMidTerm, seesTransport, seesZones, transportMenu } from "@/features/transport/access";
import { assignPupil, endAssignment, listAssignments } from "@/features/transport/assignments";
import { busLinesForTerm, saveMidTermRule, saveZoneFee } from "@/features/transport/fees";
import { addMidTermChange, listMidTermChanges } from "@/features/transport/midterm";
import { getRoute, listRoutes } from "@/features/transport/overview";
import { billsForTerm, licenceState, parseStopTime, seatLevel } from "@/features/transport/rules";
import { addStop, listCrew, moveStop, removeStop, saveCrew, saveRoute, saveVehicle, saveZoneName } from "@/features/transport/setup";
import { InputError } from "@/lib/input-error";
import { actorFor, createSchool, createUser } from "./helpers/fixtures";
import { createTestDatabase, type TestDatabase } from "./helpers/test-database";

const at = (day: string) => new Date(`${day}T10:00:00Z`);

describe("transport rules (no database)", () => {
  it("seat levels: warnings at 80 and 95 percent, full at capacity", () => {
    expect(seatLevel(15, 20)).toBe("ok");
    expect(seatLevel(16, 20)).toBe("busy");
    expect(seatLevel(19, 20)).toBe("almost_full");
    expect(seatLevel(20, 20)).toBe("full");
    expect(seatLevel(3, null)).toBe("no_bus");
  });

  it("licence: valid, expiring within 30 days, expired", () => {
    expect(licenceState("2027-03-14", "2026-12-01").kind).toBe("valid");
    expect(licenceState("2026-12-13", "2026-12-01")).toEqual({ kind: "expiring", days: 12 });
    expect(licenceState("2026-11-30", "2026-12-01").kind).toBe("expired");
    expect(licenceState(null, "2026-12-01").kind).toBe("none");
  });

  it("stop times are hours and minutes", () => {
    expect(parseStopTime("6:40", "morning time")).toBe("06:40");
    expect(parseStopTime("", "morning time")).toBe("");
    expect(() => parseStopTime("25:00", "morning time")).toThrow(InputError);
  });

  it("full-term rule bills every active rider; the manual rule only those on the bus from day one", () => {
    const term = { opensOn: "2026-09-14", closesOn: "2026-12-11" };
    const late = { status: "active" as const, effectiveOn: "2026-10-20", endedOn: null };
    const early = { ...late, effectiveOn: "2026-09-01" };
    expect(billsForTerm(late, term, "full_term")).toBe(true);
    expect(billsForTerm(late, term, "manual")).toBe(false);
    expect(billsForTerm(early, term, "manual")).toBe(true);
    expect(billsForTerm({ ...late, status: "ended" }, term, "full_term")).toBe(false);
    expect(billsForTerm({ ...late, effectiveOn: "2027-01-10" }, term, "full_term")).toBe(false);
  });
});

describe("transport", () => {
  let t: TestDatabase;
  let school: string;
  let otherSchool: string;
  let admin: Actor;
  let director: Actor;
  let office: Actor;
  let accountant: Actor;
  let teacher: Actor;
  let parent: Actor;
  let otherAdmin: Actor;
  let firstTerm: { id: string; opensOn: string; closesOn: string };
  let secondTerm: string;
  const kid: Record<string, string> = {};
  const id: Record<string, string> = {};

  beforeAll(async () => {
    t = await createTestDatabase();
    school = (await createSchool(t.db, "s12-bus")).id;
    otherSchool = (await createSchool(t.db, "s12-other")).id;
    const make = async (email: string, groupKeys: string[], s = school) => actorFor(t.db, await createUser(t.db, s, { email, groups: groupKeys }));
    admin = await make("admin@t.ng", ["administrator"]);
    director = await make("head@t.ng", ["director"]);
    office = await make("office@t.ng", ["administration"]);
    accountant = await make("accounts@t.ng", ["accountant"]);
    teacher = await make("teach@t.ng", ["class_teacher"]);
    parent = await make("okafor@example.com", ["parent"]);
    otherAdmin = await make("other@t.ng", ["administrator"], otherSchool);

    await createSession(
      admin,
      { name: "2026/27", terms: [{ opensOn: "2026-09-14", closesOn: "2026-12-11" }, { opensOn: "2027-01-04", closesOn: "2027-03-26" }, { opensOn: "2027-04-26", closesOn: "2027-07-16" }] },
      t.db,
    );
    const list = await withSchool(school, (tx) => tx.select().from(terms).orderBy(terms.number), t.db);
    firstTerm = list[0];
    secondTerm = list[1].id;
    await openTerm(admin, firstTerm.id, t.db);

    const p4 = (await createClass(admin, { name: "Primary 4", level: "primary", arms: ["A"] }, t.db)).id;
    const arm = (await withSchool(school, (tx) => tx.select().from(classArms).where(eq(classArms.classId, p4)), t.db))[0].id;
    let n = 10;
    const add = async (firstName: string, email = "") =>
      (
        await createPupil(
          admin,
          {
            firstName,
            lastName: "Okafor",
            dateOfBirth: "2017-03-14",
            gender: "female",
            classArmId: arm,
            admissionDate: "",
            homeAddress: "",
            guardian: { fullName: `Parent of ${firstName}`, relationship: "Mother", phone: `080355501${n++}`, email },
          },
          t.db,
        )
      ).id;
    kid.amina = await add("Amina", "okafor@example.com");
    kid.bayo = await add("Bayo");
    kid.chidi = await add("Chidi");
    kid.dayo = await add("Dayo");

    // School fees so every pupil gets an invoice.
    await saveFeeItem(
      office,
      null,
      { name: "School fees", category: "Tuition", amount: "185000", blocksAccess: true, appliesTo: "all", levels: [], classIds: [], pupilIds: "", schedule: "term", allowInstalments: false, status: "active" },
      t.db,
    );
  }, 900_000);

  afterAll(async () => {
    await t?.drop();
  });

  describe("set-up (Administrator)", () => {
    it("buses, zones, routes and stops; others are refused", async () => {
      id.bus = await saveVehicle(admin, null, { plate: "wis-01", capacity: "3", makeModel: "Toyota Coaster", status: "active", lastServiceOn: "2026-10-12" }, t.db);
      await expect(saveVehicle(admin, null, { plate: "WIS-01", capacity: "30", makeModel: "", status: "active", lastServiceOn: "" }, t.db)).rejects.toThrow(InputError);
      await expect(saveVehicle(admin, null, { plate: "WIS-09", capacity: "0", makeModel: "", status: "active", lastServiceOn: "" }, t.db)).rejects.toThrow(InputError);
      id.zoneA = await saveZoneName(admin, null, "Zone A · Ikoyi", t.db);
      id.zoneB = await saveZoneName(admin, null, "Zone B · Lekki", t.db);
      id.route = await saveRoute(admin, null, { name: "Route 1", vehicleId: id.bus }, t.db);
      await addStop(admin, id.route, { name: "Falomo", zoneId: id.zoneA, morningAt: "6:40", afternoonAt: "16:20" }, t.db);
      await addStop(admin, id.route, { name: "Admiralty Way", zoneId: id.zoneB, morningAt: "06:55", afternoonAt: "16:05" }, t.db);
      await addStop(admin, id.route, { name: "Spare stop", zoneId: id.zoneB, morningAt: "", afternoonAt: "" }, t.db);
      await expect(addStop(admin, id.route, { name: "No zone", zoneId: "00000000-0000-0000-0000-000000000000", morningAt: "", afternoonAt: "" }, t.db)).rejects.toThrow(InputError);

      for (const actor of [director, office, accountant, teacher, parent]) {
        await expect(saveVehicle(actor, null, { plate: "X", capacity: "3", makeModel: "", status: "active", lastServiceOn: "" }, t.db)).rejects.toThrow(ForbiddenError);
        await expect(saveZoneName(actor, null, "Zone X", t.db)).rejects.toThrow(ForbiddenError);
        await expect(saveRoute(actor, null, { name: "Route X", vehicleId: "" }, t.db)).rejects.toThrow(ForbiddenError);
        await expect(addStop(actor, id.route, { name: "X", zoneId: id.zoneA, morningAt: "", afternoonAt: "" }, t.db)).rejects.toThrow(ForbiddenError);
      }
      const detail = (await getRoute(director, id.route, t.db))!;
      expect(detail.stops.map((s) => [s.position, s.name, s.morningAt])).toEqual([
        [1, "Falomo", "06:40"],
        [2, "Admiralty Way", "06:55"],
        [3, "Spare stop", ""],
      ]);
      id.stopA = detail.stops[0].id;
      id.stopB = detail.stops[1].id;
    });

    it("stops are reordered and removed by the Administrator", async () => {
      const spare = (await getRoute(admin, id.route, t.db))!.stops[2].id;
      await moveStop(admin, spare, "up", t.db);
      expect((await getRoute(admin, id.route, t.db))!.stops.map((s) => s.name)).toEqual(["Falomo", "Spare stop", "Admiralty Way"]);
      await expect(moveStop(office, spare, "up", t.db)).rejects.toThrow(ForbiddenError);
      await removeStop(admin, spare, t.db);
      expect((await getRoute(admin, id.route, t.db))!.stops.map((s) => [s.position, s.name])).toEqual([
        [1, "Falomo"],
        [2, "Admiralty Way"],
      ]);
    });

    it("drivers and assistants come from staff records (Drivers and support)", async () => {
      const driver = await createStaff(admin, { fullName: "Mr Okon Etim", category: "drivers_support", position: "Driver", phone: "08075550190", email: "", status: "active", userId: "" }, t.db);
      const cook = await createStaff(admin, { fullName: "Mrs Cook", category: "teaching", position: "", phone: "", email: "", status: "active", userId: "" }, t.db);
      await expect(saveCrew(admin, null, { staffId: driver.id, role: "driver", licenceExpiresOn: "", vehicleId: id.bus }, t.db)).rejects.toThrow("licence");
      await expect(saveCrew(admin, null, { staffId: cook.id, role: "assistant", licenceExpiresOn: "", vehicleId: "" }, t.db)).rejects.toThrow(InputError);
      await expect(saveCrew(office, null, { staffId: driver.id, role: "driver", licenceExpiresOn: "2027-01-01", vehicleId: id.bus }, t.db)).rejects.toThrow(ForbiddenError);
      await saveCrew(admin, null, { staffId: driver.id, role: "driver", licenceExpiresOn: "2026-12-20", vehicleId: id.bus }, t.db);
      await expect(saveCrew(admin, null, { staffId: driver.id, role: "driver", licenceExpiresOn: "2026-12-20", vehicleId: id.bus }, t.db)).rejects.toThrow("already");
      const crew = await listCrew(director, t.db);
      expect(crew.map((c) => [c.name, c.role, c.plate])).toEqual([["Mr Okon Etim", "driver", "WIS-01"]]);
      expect((await listRoutes(office, t.db))[0].driver).toEqual({ name: "Mr Okon Etim", phone: "08075550190" });
    });
  });

  describe("zone fees", () => {
    it("Director, Administration and Accountant set them; the Administrator cannot (never handles fees)", async () => {
      await saveZoneFee(accountant, id.zoneA, "85,000", t.db);
      await saveZoneFee(director, id.zoneB, "105000", t.db);
      await saveZoneFee(office, id.zoneB, "90000", t.db);
      await expect(saveZoneFee(admin, id.zoneB, "1", t.db)).rejects.toThrow(ForbiddenError);
      await expect(saveZoneFee(teacher, id.zoneB, "1", t.db)).rejects.toThrow(ForbiddenError);
      await expect(saveZoneFee(office, id.zoneB, "abc", t.db)).rejects.toThrow(InputError);
      const zones = await withSchool(school, (tx) => tx.select().from(transportZones).orderBy(transportZones.name), t.db);
      expect(zones.map((z) => z.feePerTerm)).toEqual([85000, 90000]);
      const audit = await withSchool(school, (tx) => tx.select().from(auditLog).where(eq(auditLog.action, "zone.fee_changed")), t.db);
      expect(audit).toHaveLength(3);
      expect(audit[2].oldValue).toEqual({ feePerTerm: 105000 });
    });
  });

  describe("pupil assignment", () => {
    it("Administration and the Administrator assign; others are refused", async () => {
      for (const actor of [director, accountant, teacher, parent]) {
        await expect(assignPupil(actor, { pupil: kid.amina, stopId: id.stopB, effectiveOn: "2026-09-14" }, t.db)).rejects.toThrow(ForbiddenError);
      }
      expect(await assignPupil(office, { pupil: kid.amina, stopId: id.stopB, effectiveOn: "2026-09-14" }, t.db)).toEqual({ warning: null });
      const second = await assignPupil(admin, { pupil: kid.bayo, stopId: id.stopA, effectiveOn: "2026-09-14" }, t.db);
      expect(second.warning).toBeNull(); // 2 of 3 = 67%
    });

    it("warns as the bus fills and refuses a pupil when it is full", async () => {
      const third = await assignPupil(office, { pupil: kid.chidi, stopId: id.stopA, effectiveOn: "2026-09-14" }, t.db);
      expect(third.warning).toBe("Route 1 is now full (3 of 3 seats).");
      await expect(assignPupil(office, { pupil: kid.dayo, stopId: id.stopA, effectiveOn: "2026-09-14" }, t.db)).rejects.toThrow("Route 1 is full");
      // Moving a pupil between stops on the same route takes no extra seat.
      await assignPupil(office, { pupil: kid.chidi, stopId: id.stopB, effectiveOn: "2026-09-20" }, t.db);
      const page = await listAssignments(director, t.db);
      expect(page.rows.find((r) => r.pupilId === kid.chidi)?.stopName).toBe("Admiralty Way");
      expect(page.routes[0].level).toBe("full");
      const history = await withSchool(school, (tx) => tx.select().from(transportAssignments).where(eq(transportAssignments.pupilId, kid.chidi)), t.db);
      expect(history.map((h) => h.status).sort()).toEqual(["active", "ended"]);
    });

    it("a bus cannot be given fewer seats than its riders", async () => {
      await expect(saveVehicle(admin, id.bus, { plate: "WIS-01", capacity: "2", makeModel: "", status: "active", lastServiceOn: "" }, t.db)).rejects.toThrow("3 pupils");
    });
  });

  describe("billing", () => {
    it("assigning a pupil to Zone B adds the Zone B fee to the next invoice", async () => {
      await issueInvoices(accountant, firstTerm.id, at("2026-09-21"), t.db);
      const bus = await withSchool(
        school,
        async (tx) => {
          const all = await tx
            .select({ pupilId: invoices.pupilId, name: invoiceLines.name, amount: invoiceLines.amount, blocksAccess: invoiceLines.blocksAccess, feeItemId: invoiceLines.feeItemId })
            .from(invoiceLines)
            .innerJoin(invoices, eq(invoices.id, invoiceLines.invoiceId));
          return all.filter((l) => l.feeItemId === null);
        },
        t.db,
      );
      const of = (pupil: string) => bus.filter((l) => l.pupilId === pupil).map((l) => [l.name, l.amount, l.blocksAccess]);
      expect(of(kid.amina)).toEqual([["Transport · Zone B · Lekki", 90000, false]]);
      expect(of(kid.bayo)).toEqual([["Transport · Zone A · Ikoyi", 85000, false]]);
      expect(of(kid.chidi)).toEqual([["Transport · Zone B · Lekki", 90000, false]]);
      expect(of(kid.dayo)).toEqual([]); // not on a bus
    });

    it("a pupil put on a bus after the invoice is billed on the next one, not this one", async () => {
      await endAssignment(office, (await listAssignments(office, t.db)).rows.find((r) => r.pupilId === kid.bayo)!.id, "2026-10-01", t.db);
      await assignPupil(office, { pupil: kid.dayo, stopId: id.stopB, effectiveOn: "2026-10-05" }, t.db);
      const dayoInvoice = await withSchool(school, (tx) => tx.select().from(invoices).where(and(eq(invoices.pupilId, kid.dayo), eq(invoices.termId, firstTerm.id))), t.db);
      const dayoLines = await withSchool(school, (tx) => tx.select().from(invoiceLines).where(eq(invoiceLines.invoiceId, dayoInvoice[0].id)), t.db);
      expect(dayoLines.map((l) => l.name)).toEqual(["School fees"]);
      // Next term's bill includes the bus; Bayo, who left, is not billed.
      const next = await withSchool(school, (tx) => tx.select().from(terms).where(eq(terms.id, secondTerm)), t.db);
      const lines = await withSchool(school, (tx) => busLinesForTerm(tx, next[0], [kid.amina, kid.bayo, kid.dayo]), t.db);
      expect([...lines.keys()].sort()).toEqual([kid.amina, kid.dayo].sort());
    });

    it("the manual rule leaves a late joiner for the Accountant; only fee setters change it", async () => {
      await expect(saveMidTermRule(admin, "manual", t.db)).rejects.toThrow(ForbiddenError);
      await saveMidTermRule(accountant, "manual", t.db);
      const lines = await withSchool(school, (tx) => busLinesForTerm(tx, firstTerm, [kid.amina, kid.dayo]), t.db);
      expect([...lines.keys()]).toEqual([kid.amina]); // Dayo joined on 5 October
      await saveMidTermRule(director, "full_term", t.db);
    });
  });

  describe("mid-term join or leave", () => {
    it("only the Accountant enters a charge or credit; it lands on the invoice and in the audit log", async () => {
      const input = { pupil: "", kind: "join", effectiveOn: "2026-10-05", direction: "charge", amount: "60000", reason: "Joined in week 4" };
      const [dayo] = await withSchool(school, (tx) => tx.select().from(invoices).where(eq(invoices.pupilId, kid.dayo)), t.db);
      // Bayo left on 1 October and Dayo joined on 5 October, after invoices were issued.
      const admission = (await listAssignments(office, t.db)).rows.find((r) => r.pupilId === kid.dayo)!.admissionNumber;
      for (const actor of [director, office, admin]) {
        await expect(addMidTermChange(actor, { ...input, pupil: admission }, at("2026-10-06"), t.db)).rejects.toThrow(ForbiddenError);
      }
      await expect(addMidTermChange(accountant, { ...input, pupil: admission, reason: " " }, at("2026-10-06"), t.db)).rejects.toThrow(InputError);
      await addMidTermChange(accountant, { ...input, pupil: admission }, at("2026-10-06"), t.db);
      const lines = await withSchool(school, (tx) => tx.select().from(invoiceLines).where(eq(invoiceLines.invoiceId, dayo.id)), t.db);
      expect(lines.map((l) => [l.name, l.amount]).sort()).toEqual([
        ["Bus fee (mid-term) · Route 1", 60000],
        ["School fees", 185000],
      ]);

      const list = await listMidTermChanges(director, t.db);
      expect(list.map((c) => [c.pupilName, c.kind, c.amount, c.enteredByName])).toEqual([["Dayo Okafor", "join", 60000, accountant.fullName]]);
      await expect(listMidTermChanges(office, t.db)).rejects.toThrow(ForbiddenError);
      const audit = await withSchool(school, (tx) => tx.select().from(auditLog).where(eq(auditLog.action, "transport.mid_term_line")), t.db);
      expect(audit).toHaveLength(1);
    });

    it("a credit cannot exceed the bus fee left on the invoice", async () => {
      const admission = (await listAssignments(office, t.db)).rows.find((r) => r.pupilId === kid.amina)!.admissionNumber;
      const base = { pupil: admission, kind: "leave", effectiveOn: "2026-11-01", direction: "credit", reason: "Moved away" };
      await expect(addMidTermChange(accountant, { ...base, amount: "95000" }, at("2026-11-01"), t.db)).rejects.toThrow("left to credit");
      await addMidTermChange(accountant, { ...base, amount: "30000" }, at("2026-11-01"), t.db);
      const [inv] = await withSchool(school, (tx) => tx.select().from(invoices).where(eq(invoices.pupilId, kid.amina)), t.db);
      const lines = await withSchool(school, (tx) => tx.select().from(invoiceLines).where(eq(invoiceLines.invoiceId, inv.id)), t.db);
      expect(lines.find((l) => l.kind === "adjustment")?.amount).toBe(-30000);
    });
  });

  describe("who sees what", () => {
    it("menus and pages follow the role matrix", () => {
      expect(transportMenu(admin).map((l) => l.label)).toEqual(["Routes", "Vehicles", "Drivers and assistants", "Zones and zone fees", "Pupil assignment"]);
      expect(transportMenu(director).map((l) => l.label)).toContain("Mid-term join or leave");
      expect(transportMenu(accountant).map((l) => l.label)).toEqual(["Zones and zone fees", "Mid-term join or leave"]);
      expect(transportMenu(teacher)).toEqual([]);
      expect(seesTransport(accountant)).toBe(false);
      expect(seesZones(accountant)).toBe(true);
      expect(seesMidTerm(office)).toBe(false);
    });

    it("staff without transport permissions are refused on the server", async () => {
      await expect(listRoutes(teacher, t.db)).rejects.toThrow(ForbiddenError);
      await expect(listRoutes(accountant, t.db)).rejects.toThrow(ForbiddenError);
      await expect(listAssignments(parent, t.db)).rejects.toThrow(ForbiddenError);
    });

    it("a parent sees their child's route, zone and stop", async () => {
      const profile = await getParentProfile(parent, t.db);
      expect(profile.children[0].bus).toMatchObject({ routeName: "Route 1", zoneName: "Zone B · Lekki", stopName: "Admiralty Way", morningAt: "06:55", plate: "WIS-01" });
    });
  });

  describe("tenant isolation", () => {
    const tables = { vehicles, busCrew, transportZones, routes, routeStops, transportAssignments, transportChanges };

    it("another school sees none of the seven transport tables", async () => {
      for (const table of Object.values(tables)) {
        expect(await withSchool(otherSchool, (tx) => tx.select().from(table), t.db)).toHaveLength(0);
        expect((await withSchool(school, (tx) => tx.select().from(table), t.db)).length).toBeGreaterThan(0);
      }
      expect(await listRoutes(otherAdmin, t.db)).toEqual([]);
      expect(await getRoute(otherAdmin, id.route, t.db)).toBeNull();
      await expect(addStop(otherAdmin, id.route, { name: "X", zoneId: id.zoneA, morningAt: "", afternoonAt: "" }, t.db)).rejects.toThrow(InputError);
      await expect(saveZoneName(otherAdmin, id.zoneA, "Stolen", t.db)).rejects.toThrow(InputError);
    });

    it("cannot write transport rows into another school", async () => {
      await expect(withSchool(otherSchool, (tx) => tx.insert(vehicles).values({ schoolId: school, plate: "HACK", capacity: 1 }), t.db)).rejects.toThrow();
      await expect(withSchool(otherSchool, (tx) => tx.insert(transportZones).values({ schoolId: school, name: "Hack" }), t.db)).rejects.toThrow();
      await expect(withSchool(otherSchool, (tx) => tx.insert(routes).values({ schoolId: school, name: "Hack" }), t.db)).rejects.toThrow();
      const [stop] = await withSchool(school, (tx) => tx.select().from(routeStops), t.db);
      await expect(withSchool(otherSchool, (tx) => tx.insert(routeStops).values({ ...stop, id: undefined, name: "Hack" }), t.db)).rejects.toThrow();
      const [crew] = await withSchool(school, (tx) => tx.select().from(busCrew), t.db);
      await expect(withSchool(otherSchool, (tx) => tx.insert(busCrew).values({ ...crew, id: undefined }), t.db)).rejects.toThrow();
      const [assignment] = await withSchool(school, (tx) => tx.select().from(transportAssignments), t.db);
      await expect(withSchool(otherSchool, (tx) => tx.insert(transportAssignments).values({ ...assignment, id: undefined, status: "ended" }), t.db)).rejects.toThrow();
      const [change] = await withSchool(school, (tx) => tx.select().from(transportChanges), t.db);
      await expect(withSchool(otherSchool, (tx) => tx.insert(transportChanges).values({ ...change, id: undefined }), t.db)).rejects.toThrow();
    });
  });
});
