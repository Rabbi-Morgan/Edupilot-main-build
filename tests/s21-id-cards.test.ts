// Pupil ID cards (S21): the rules (status, School ID file names, Valid to), who may print
// (checked on the server), printing issues the pupil's own gate QR and logs the print, the gate
// scans a pupil card as that one child, a lost card is refused at the gate after a reissue,
// changing the design changes every card, the ID cards switch, bulk photos by file name, the
// 6 MB photo refused, and tenant isolation for id_cards.
// Acceptance (plan): upload a 6 MB photo and see it rejected; print a card and scan its QR at the
// gate scanner; change the design and see all cards change.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, desc, eq, isNull } from "drizzle-orm";
import { auditLog, classArms, idCards, pupils, schools, terms } from "@/db/schema";
import { withSchool } from "@/db/tenant";
import { lookupGateCode, recordGateScan } from "@/features/attendance/gate";
import { cardStatus, mayUseIdCards, pupilQrPayload, schoolIdKey, validTo } from "@/features/id-cards/rules";
import { getIdCardsPage, getPrintCards, printCards, pupilForCardToken, reportCardLost, saveCardDesign } from "@/features/id-cards/service";
import { ForbiddenError, type Actor } from "@/features/permissions/actor";
import { createPupil, setPupilPhoto, setPupilPhotoByFileName } from "@/features/pupils/pupils";
import { createClass } from "@/features/setup/classes";
import { createSession, openTerm } from "@/features/setup/terms";
import { InputError } from "@/lib/input-error";
import { actorFor, createSchool, createUser } from "./helpers/fixtures";
import { createTestDatabase, type TestDatabase } from "./helpers/test-database";

const MONDAY = "2026-12-07";
const at = (lagosTime: string) => new Date(`${MONDAY}T${lagosTime}:00+01:00`);
// The first bytes of a JPEG, padded: enough for the photo checks.
const jpeg = (size: number) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(size - 4)]);

describe("rules", () => {
  it("names a card's status as Figma does", () => {
    expect(cardStatus(null)).toBe("not_printed");
    expect(cardStatus({ printCount: 0, replacesId: null })).toBe("not_printed");
    expect(cardStatus({ printCount: 2, replacesId: null })).toBe("printed");
    expect(cardStatus({ printCount: 0, replacesId: "x" })).toBe("reissued");
  });
  it("matches a photo file name to a School ID whatever the separators", () => {
    expect(schoolIdKey("WIS-2022-0412.jpg")).toBe("WIS20220412");
    expect(schoolIdKey("wis_2022_0412.PNG")).toBe("WIS20220412");
    expect(schoolIdKey("WIS/2022/0412")).toBe("WIS20220412");
  });
  it("prints Valid to as the month the school year ends", () => {
    expect(validTo("2027-07-16")).toBe("Jul 2027");
    expect(validTo(null)).toBe("");
    expect(pupilQrPayload("abc")).toBe("PUPIL:abc");
  });
});

describe("ID cards", () => {
  let t: TestDatabase;
  let school: string;
  let otherSchool: string;
  let admin: Actor;
  let office: Actor;
  let teacher: Actor;
  let gate: Actor;
  let otherAdmin: Actor;
  let armA: string;
  const kid: Record<string, { id: string; admissionNumber: string }> = {};

  const liveToken = async (pupilId: string) =>
    (await withSchool(school, (tx) => tx.select().from(idCards).where(and(eq(idCards.pupilId, pupilId), isNull(idCards.cancelledAt))), t.db))[0]?.qrToken;
  const lastAudit = async () =>
    (await withSchool(school, (tx) => tx.select().from(auditLog).orderBy(desc(auditLog.createdAt)).limit(1), t.db))[0];

  beforeAll(async () => {
    t = await createTestDatabase();
    school = (await createSchool(t.db, "s21-cards")).id;
    otherSchool = (await createSchool(t.db, "s21-other")).id;
    const make = async (email: string, groups: string[], id = school) => actorFor(t.db, await createUser(t.db, id, { email, groups }));
    admin = await make("admin@t.ng", ["administrator"]);
    office = await make("office@t.ng", ["administration"]);
    teacher = await make("teach@t.ng", ["class_teacher"]);
    gate = await make("gate@t.ng", ["gate_staff"]);
    otherAdmin = await make("other@t.ng", ["administrator"], otherSchool);

    await createSession(
      admin,
      { name: "2026/27", terms: [{ opensOn: "2026-09-14", closesOn: "2026-12-11" }, { opensOn: "2027-01-04", closesOn: "2027-03-26" }, { opensOn: "2027-04-26", closesOn: "2027-07-16" }] },
      t.db,
    );
    const [first] = await withSchool(school, (tx) => tx.select().from(terms).where(eq(terms.opensOn, "2026-09-14")), t.db);
    await openTerm(admin, first.id, t.db);
    const p4 = (await createClass(admin, { name: "Primary 4", level: "primary", arms: ["A"] }, t.db)).id;
    [{ id: armA }] = await withSchool(school, (tx) => tx.select({ id: classArms.id }).from(classArms).where(eq(classArms.classId, p4)), t.db);
    const mother = { fullName: "Mrs Okafor", relationship: "Mother", phone: "08035550142", email: "" };
    const add = (firstName: string) =>
      createPupil(admin, { firstName, lastName: "Okafor", dateOfBirth: "2017-03-14", gender: "female", classArmId: armA, admissionDate: "", homeAddress: "", guardian: mother }, t.db);
    kid.amina = await add("Amina");
    kid.bayo = await add("Bayo");
  }, 900_000);

  afterAll(async () => {
    await t?.drop();
  });

  it("refuses people without pupils.edit, on the server", async () => {
    expect(mayUseIdCards(teacher)).toBe(false);
    expect(mayUseIdCards(office)).toBe(true);
    await expect(printCards(teacher, { armId: armA }, new Date(), t.db)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(saveCardDesign(teacher, "bold", t.db)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(getIdCardsPage(gate, armA, t.db)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("lists the class with no cards printed, then Print class issues and logs them", async () => {
    let page = await getIdCardsPage(office, armA, t.db);
    expect(page.cards.map((c) => c.status)).toEqual(["not_printed", "not_printed"]);
    expect(page.school.validTo).toBe("Jul 2027");
    expect(page.school.session).toBe("2026/27");
    await printCards(office, { armId: armA }, new Date(), t.db);
    page = await getIdCardsPage(office, armA, t.db);
    expect(page.cards.map((c) => c.status)).toEqual(["printed", "printed"]);
    expect((await lastAudit()).action).toBe("id_cards.printed");
    const sheet = await getPrintCards(office, { armId: armA }, t.db);
    expect(sheet.cards).toHaveLength(2);
    expect(sheet.cards[0].qrSvg).toContain("<svg");
    // Reprinting keeps the same card and QR.
    const before = await liveToken(kid.amina.id);
    await printCards(office, { pupilIds: [kid.amina.id] }, new Date(), t.db);
    expect(await liveToken(kid.amina.id)).toBe(before);
  });

  it("the gate scans a pupil card as that one child, not the whole family", async () => {
    const code = pupilQrPayload((await liveToken(kid.amina.id))!);
    const found = await lookupGateCode(gate, code, at("07:40"), t.db);
    expect(found.children.map((c) => c.name)).toEqual(["Amina Okafor"]);
    const result = await recordGateScan(gate, { direction: "in", pupilIds: [kid.amina.id] }, at("07:40"), t.db);
    expect(result.names).toEqual(["Amina Okafor"]);
  });

  it("a lost card stops opening the gate; the new card works and the sibling's card is untouched", async () => {
    const old = (await liveToken(kid.amina.id))!;
    const bayo = await liveToken(kid.bayo.id);
    await reportCardLost(office, kid.amina.id, new Date(), t.db);
    expect((await lastAudit()).action).toBe("id_cards.reported_lost");
    await expect(lookupGateCode(gate, pupilQrPayload(old), at("07:45"), t.db)).rejects.toThrow("reported lost");
    const fresh = (await liveToken(kid.amina.id))!;
    expect(fresh).not.toBe(old);
    expect((await lookupGateCode(gate, pupilQrPayload(fresh), at("07:45"), t.db)).children).toHaveLength(1);
    expect(await liveToken(kid.bayo.id)).toBe(bayo);
    const page = await getIdCardsPage(office, armA, t.db);
    expect(page.cards.find((c) => c.pupilId === kid.amina.id)?.status).toBe("reissued");
    await expect(reportCardLost(office, "00000000-0000-0000-0000-000000000000", new Date(), t.db)).rejects.toBeInstanceOf(InputError);
  });

  it("changing the design changes every card, with an audit record", async () => {
    expect((await getPrintCards(office, { armId: armA }, t.db)).design).toBe("classic");
    await saveCardDesign(office, "landscape", t.db);
    const audit = await lastAudit();
    expect(audit.action).toBe("id_cards.design_changed");
    expect(audit.oldValue).toEqual({ design: "classic" });
    expect((await getPrintCards(office, { armId: armA }, t.db)).design).toBe("landscape");
    await expect(saveCardDesign(office, "fancy", t.db)).rejects.toBeInstanceOf(InputError);
  });

  it("the ID cards switch (Platform Console) turns the module off on the server", async () => {
    await t.db.update(schools).set({ featureIdCards: false }).where(eq(schools.id, school));
    try {
      const fresh = await actorFor(t.db, { id: office.userId, schoolId: school, fullName: office.fullName, email: office.email });
      expect(mayUseIdCards(fresh)).toBe(false);
      await expect(printCards(office, { armId: armA }, new Date(), t.db)).rejects.toBeInstanceOf(ForbiddenError);
    } finally {
      await t.db.update(schools).set({ featureIdCards: true }).where(eq(schools.id, school));
    }
  });

  it("bulk photos match the School ID in the file name; a 6 MB photo is refused", async () => {
    const fileName = `${kid.bayo.admissionNumber.replace(/\//g, "-")}.jpg`;
    expect(await setPupilPhotoByFileName(office, fileName, jpeg(30_000), t.db)).toBe("Bayo Okafor");
    const [row] = await withSchool(school, (tx) => tx.select({ photo: pupils.photo }).from(pupils).where(eq(pupils.id, kid.bayo.id)), t.db);
    expect(row.photo?.length).toBe(30_000);
    await expect(setPupilPhotoByFileName(office, "NOPE-1.jpg", jpeg(1000), t.db)).rejects.toThrow("No pupil has the School ID");
    await expect(setPupilPhoto(office, kid.amina.id, jpeg(6 * 1024 * 1024), t.db)).rejects.toThrow("too large");
    await expect(setPupilPhotoByFileName(teacher, fileName, jpeg(1000), t.db)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("keeps id_cards inside their school (RLS)", async () => {
    const token = (await liveToken(kid.amina.id))!;
    expect(await withSchool(otherSchool, (tx) => tx.select().from(idCards), t.db)).toHaveLength(0);
    await expect(withSchool(otherSchool, (tx) => pupilForCardToken(tx, token), t.db)).rejects.toBeInstanceOf(InputError);
    await expect(lookupGateCode(otherAdmin, pupilQrPayload(token), at("07:50"), t.db)).rejects.toBeInstanceOf(InputError);
    await expect(
      withSchool(otherSchool, (tx) => tx.insert(idCards).values({ schoolId: school, pupilId: kid.amina.id, qrToken: "x" }), t.db),
    ).rejects.toThrow();
  });
});
