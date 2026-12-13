// Report cards of one class arm for one term (Figma A07.3, A07.3b, A07.3c, A07.18): everything a
// card prints, read in one transaction. The sums are in card-calc.ts.
// A card lists the pupils with results in this arm for the term (subject_results keeps the
// arm a result was entered in, so a pupil who moved class later still gets this term's card).
import { and, asc, eq, inArray } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import {
  armClassTeachers,
  classApprovals,
  pupilComments,
  pupils,
  rubricLevels,
  schoolProfiles,
  schools,
  staff,
  subjectResults,
  subjects,
  users,
  type SchemeBand,
  type SchemeComponent,
} from "@/db/schema";
import { withSchool, type TenantTx } from "@/db/tenant";
import { attendanceTotalsIn } from "@/features/attendance/totals";
import { readSettings } from "@/features/attendance/settings";
import { schoolClock } from "@/features/attendance/clock";
import type { Actor } from "@/features/permissions/actor";
import { armInfo, type Arm } from "@/features/results/access";
import { isRubricLevel, termScheme } from "@/features/results/schemes";
import { formatDay } from "@/lib/format";
import { blockedPupils } from "@/features/fees/block";
import { InputError } from "@/lib/input-error";
import { assertArmReports, nextTermOpens, reportTerm, type ReportTerm } from "./access";
import { ageOn, classNumbers, type CardSubjectInfo, type PupilNumbers } from "./card-calc";
import { layoutOf, type CardLayout } from "./layouts";
import { signatureImages } from "@/features/signatures/service";

export type CardSchool = { name: string; address: string; email: string; motto: string; shortName: string; hasLogo: boolean; logoVersion: number; theme: string };

export type PupilCard = {
  pupil: { id: string; name: string; admissionNumber: string; gender: string; age: number; photoUrl: string | null };
  numbers: PupilNumbers;
  attendance: { openDays: number; present: number; absent: number };
  comments: { classTeacher: string; head: string };
  // S9: unpaid school fees after the block date. Staff still see the card; parents will not (S11).
  feeBlocked: boolean;
};

export type ClassCards = {
  school: CardSchool;
  term: ReportTerm;
  arm: Arm;
  layout: CardLayout;
  components: SchemeComponent[];
  bands: SchemeBand[];
  passMark: number;
  rubric: { position: number; label: string; meaning: string }[];
  classSize: number;
  classAverage: number | null;
  nextTermBegins: string | null;
  classTeacher: string;
  headName: string;
  // Null until the class's results are approved: the cards are then a preview.
  // S22: the class teacher's and the Director's signatures (PNG data URLs) frozen at approval.
  approval: { by: string; on: string; signatures: { classTeacher: string | null; director: string | null } } | null;
  cards: PupilCard[];
};

export async function schoolOf(tx: TenantTx): Promise<CardSchool & { headName: string }> {
  const [school] = await tx.select({ name: schools.name }).from(schools);
  const [p] = await tx
    .select({
      address: schoolProfiles.address,
      email: schoolProfiles.email,
      motto: schoolProfiles.motto,
      shortName: schoolProfiles.shortName,
      headName: schoolProfiles.headName,
      theme: schoolProfiles.theme,
      logoType: schoolProfiles.logoType,
      logoUpdatedAt: schoolProfiles.logoUpdatedAt,
    })
    .from(schoolProfiles);
  return {
    name: school.name,
    address: p?.address ?? "",
    email: p?.email ?? "",
    motto: p?.motto ?? "",
    shortName: p?.shortName ?? "",
    headName: p?.headName ?? "",
    theme: p?.theme ?? "indigo",
    hasLogo: Boolean(p?.logoType),
    logoVersion: p?.logoUpdatedAt?.getTime() ?? 0,
  };
}

async function approvalFor(tx: TenantTx, termId: string, armId: string) {
  const [row] = await tx
    .select({
      at: classApprovals.approvedAt,
      by: users.fullName,
      teacherSig: classApprovals.classTeacherSignatureId,
      directorSig: classApprovals.directorSignatureId,
    })
    .from(classApprovals)
    .leftJoin(users, eq(users.id, classApprovals.approvedBy))
    .where(and(eq(classApprovals.termId, termId), eq(classApprovals.classArmId, armId)));
  if (!row) return null;
  const images = await signatureImages(tx, [row.teacherSig, row.directorSig]);
  return {
    by: row.by ?? "a former user",
    on: formatDay(row.at.toISOString().slice(0, 10)),
    signatures: { classTeacher: row.teacherSig ? (images.get(row.teacherSig) ?? null) : null, director: row.directorSig ? (images.get(row.directorSig) ?? null) : null },
  };
}

async function classTeacherOf(tx: TenantTx, armId: string): Promise<string> {
  const [row] = await tx
    .select({ name: staff.fullName })
    .from(armClassTeachers)
    .innerJoin(staff, eq(staff.id, armClassTeachers.staffId))
    .where(eq(armClassTeachers.classArmId, armId));
  return row?.name ?? "";
}

// Attendance counts from the first day of term to its last day, or to today while it runs.
async function attendanceRange(tx: TenantTx, term: ReportTerm) {
  const settings = await readSettings(tx);
  const today = schoolClock(new Date(), settings.timeZone).day;
  return { from: term.opensOn, to: term.closesOn < today ? term.closesOn : today };
}

export type CardsRequest = { armId: string; termId?: string; pupilId?: string };

// Where a card's photo comes from. Staff pages use the staff photo route; the parent portal and
// result links (S11) pass their own, which check the parent or the link instead.
export type PhotoUrl = (pupilId: string, version: number) => string;
const staffPhoto: PhotoUrl = (id, version) => `/pupils/${id}/photo?v=${version}`;

export async function getClassCards(actor: Actor, request: CardsRequest, db: Db = getDb()): Promise<ClassCards> {
  return withSchool(
    actor.schoolId,
    async (tx) => {
      await assertArmReports(tx, actor, request.armId);
      return buildCards(tx, request, staffPhoto);
    },
    db,
  );
}

// The cards themselves, with no permission check: callers check who may see them first.
export async function buildCards(tx: TenantTx, request: CardsRequest, photoUrl: PhotoUrl): Promise<ClassCards> {
  const arm = await armInfo(tx, request.armId);
  const { term, terms } = await reportTerm(tx, request.termId);
  const school = await schoolOf(tx);
  const scheme = await termScheme(tx, term.id, arm.level);
  const rubric = isRubricLevel(arm.level) ? await rubricWithMeaning(tx) : [];

  const results = await tx
    .select({
      pupilId: subjectResults.pupilId,
      subjectId: subjectResults.subjectId,
      marks: subjectResults.marks,
      rubricLevel: subjectResults.rubricLevel,
      comment: subjectResults.comment,
    })
    .from(subjectResults)
    .where(and(eq(subjectResults.termId, term.id), eq(subjectResults.classArmId, arm.id)));
  const pupilIds = [...new Set(results.map((r) => r.pupilId))];
  const subjectIds = [...new Set(results.map((r) => r.subjectId))];

  const subjectRows: CardSubjectInfo[] = subjectIds.length
    ? await tx
        .select({ id: subjects.id, name: subjects.name, group: subjects.reportGroup, gradeOnly: subjects.gradeOnly })
        .from(subjects)
        .where(inArray(subjects.id, subjectIds))
    : [];
  const numbers = classNumbers(results, subjectRows, scheme.components, scheme.bands);

  const wanted = request.pupilId ? pupilIds.filter((id) => id === request.pupilId) : pupilIds;
  if (request.pupilId && wanted.length === 0) throw new InputError("That pupil has no results in this class for the term.");
  const people = wanted.length
    ? await tx
        .select({
          id: pupils.id,
          firstName: pupils.firstName,
          lastName: pupils.lastName,
          admissionNumber: pupils.admissionNumber,
          gender: pupils.gender,
          dateOfBirth: pupils.dateOfBirth,
          photoUpdatedAt: pupils.photoUpdatedAt,
        })
        .from(pupils)
        .where(inArray(pupils.id, wanted))
        .orderBy(pupils.firstName, pupils.lastName)
    : [];
  const comments = wanted.length
    ? await tx
        .select({ pupilId: pupilComments.pupilId, classTeacher: pupilComments.classTeacherComment, head: pupilComments.headComment })
        .from(pupilComments)
        .where(and(eq(pupilComments.termId, term.id), inArray(pupilComments.pupilId, wanted)))
    : [];
  const commentOf = new Map(comments.map((c) => [c.pupilId, c]));
  const range = await attendanceRange(tx, term);
  const attendance = await attendanceTotalsIn(tx, wanted, range.from, range.to);
  const blocked = await blockedPupils(tx, wanted);

  const cards: PupilCard[] = people.map((p) => {
    const days = attendance.get(p.id) ?? { openDays: 0, present: 0 };
    return {
      pupil: {
        id: p.id,
        name: `${p.firstName} ${p.lastName}`,
        admissionNumber: p.admissionNumber,
        gender: p.gender === "female" ? "Female" : "Male",
        age: ageOn(p.dateOfBirth, term.opensOn),
        photoUrl: p.photoUpdatedAt ? photoUrl(p.id, p.photoUpdatedAt.getTime()) : null,
      },
      numbers: numbers.pupils.get(p.id)!,
      attendance: { openDays: days.openDays, present: days.present, absent: days.openDays - days.present },
      comments: { classTeacher: commentOf.get(p.id)?.classTeacher ?? "", head: commentOf.get(p.id)?.head ?? "" },
      feeBlocked: blocked.has(p.id),
    };
  });

  const { headName, ...card } = school;
  return {
    school: card,
    term,
    arm,
    layout: await layoutOf(tx, arm.level),
    components: scheme.components,
    bands: scheme.bands,
    passMark: scheme.passMark,
    rubric,
    classSize: pupilIds.length,
    classAverage: numbers.classAverage,
    nextTermBegins: nextTermOpens(terms, term),
    classTeacher: await classTeacherOf(tx, arm.id),
    headName,
    approval: await approvalFor(tx, term.id, arm.id),
    cards,
  };
}

// One pupil's card for one term, for parents (S11): only once the class's results are approved
// (brief: parents see published terms only). The arm is the one the results were entered in.
// Null when there is no approved card. The caller checks the parent or the link first.
export async function approvedPupilCard(tx: TenantTx, pupilId: string, termId: string, photoUrl: PhotoUrl): Promise<ClassCards | null> {
  const [row] = await tx
    .select({ armId: subjectResults.classArmId })
    .from(subjectResults)
    .innerJoin(classApprovals, and(eq(classApprovals.termId, subjectResults.termId), eq(classApprovals.classArmId, subjectResults.classArmId)))
    .where(and(eq(subjectResults.pupilId, pupilId), eq(subjectResults.termId, termId)))
    .limit(1);
  if (!row?.armId) return null;
  return buildCards(tx, { armId: row.armId, termId, pupilId }, photoUrl);
}

// The early-years scale with its meaning, for the rubric key (Figma A07.18).
async function rubricWithMeaning(tx: TenantTx) {
  return tx
    .select({ position: rubricLevels.position, label: rubricLevels.label, meaning: rubricLevels.meaning })
    .from(rubricLevels)
    .orderBy(asc(rubricLevels.position));
}
