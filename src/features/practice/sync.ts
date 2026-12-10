// Sends a linked pupil's mock result back to their school (plan S16: "results sent back to
// the school app for parent, class/subject teachers and management, view only").
//
// The practice side is CENTRAL PRACTICE DATA (owner connection). The school's copy goes into
// its own tenant table, mock_results, inside withSchool for that pupil's school only. Only
// the exam, score, weak topics, tab leaves and time used cross over; never the answers.
import { eq } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { mockResults, practiceAccounts, practiceAttempts, pupils } from "@/db/schema";
import { withSchool } from "@/db/tenant";
import { attemptResult } from "./results";

export async function sendResultToSchool(db: Db = getDb(), attemptId: string): Promise<boolean> {
  const [who] = await db
    .select({ schoolId: practiceAccounts.schoolId, pupilId: practiceAccounts.pupilId })
    .from(practiceAttempts)
    .innerJoin(practiceAccounts, eq(practiceAccounts.id, practiceAttempts.accountId))
    .where(eq(practiceAttempts.id, attemptId))
    .limit(1);
  // Outside pupils have no school: nothing to send.
  if (!who?.schoolId || !who.pupilId) return false;
  const result = await attemptResult(null, attemptId, db);
  const { schoolId, pupilId } = who;
  return withSchool(
    schoolId,
    async (tx) => {
      // The pupil may have been deleted from the school since: then nothing is sent.
      const [pupil] = await tx.select({ classArmId: pupils.classArmId }).from(pupils).where(eq(pupils.id, pupilId)).limit(1);
      if (!pupil) return false;
      await tx
        .insert(mockResults)
        .values({
          schoolId,
          pupilId,
          classArmId: pupil.classArmId,
          attemptId,
          examName: result.formatName,
          subject: result.subject,
          mockTitle: result.title,
          score: result.score,
          total: result.total,
          weakTopics: result.weakTopics,
          tabLeaves: result.tabLeaves,
          minutesUsed: result.minutesUsed,
          satAt: result.satAt,
        })
        .onConflictDoNothing({ target: mockResults.attemptId });
      return true;
    },
    db,
  );
}
