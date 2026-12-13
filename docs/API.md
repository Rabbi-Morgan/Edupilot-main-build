# API

Edupilot uses Next.js server components and server actions. List every server action and
route handler here as it is added, with the permission it needs.

Permissions are checked on the server twice over: pages call `requirePermission()` (sends
the person to `/no-access`), and every service function calls `assertCan()` (throws
`ForbiddenError`), so a hand-made request to a server action is refused too.

## Pages

| Path | Added in | Who can open it | Purpose |
|---|---|---|---|
| /health | S0 | anyone | App and database status |
| /dev/components | S0 | development only (404 in production) | Component preview |
| /dev/components/app-shell | S0 | development only (404 in production) | AppShell layout preview |
| / | S0, changed S1, S13 | signed in | Home dashboard (Figma A01 Home): tiles by the most senior role, sections by permission (`src/features/dashboard/home.ts`). Not signed in → /sign-in; parents → /parent; Gate Staff with nothing else → /gate |
| /sign-in | S1, passwords 2026-12-10 | anyone (signed-in people are sent on) | Username, email or School ID + password. Figma A02.1 layout |
| /invite?token= | passwords | public; opening uses nothing up | "Set your password" for an invitation (30 days, once) |
| /forgot-password | passwords | public | Ask for a reset link; same answer whether or not the account exists |
| /reset-password?token= | passwords | public; opening uses nothing up | Choose a new password (1 hour, once) |
| /account/password | passwords | signed in | Change your password; other devices are signed out |
| /welcome | S1 | signed in | "Welcome back". Figma A02.3 |
| /no-access | S1 | anyone | Shown when a page needs a permission the person does not have |
| /access/users | S1 | `users.view` | Users list, search, group filter, invite. Figma A04.1 |
| /access/users/[id] | S1 | `users.view` (changes need `users.manage`) | One person's groups and account status |
| /access/groups | S1 | `users.view` | Every person in every group |
| /access/permissions | S1 | `users.view` (changes need `users.manage`) | Permissions matrix. Figma A04.2 |
| /access/audit | S1 | `audit.view` | Audit log viewer. Figma A04.3 |
| /account/sessions | S1 | signed in (own sessions only) | Your sessions. Figma A02.5 |
| /dev/mail | S1 | development only (404 in production) | Emails the app would have sent |
| /setup | S2 | `school.manage` | Redirects to /setup/profile |
| /setup/profile | S2 | `school.manage` | School profile, bank account, logo, colour theme. Figma A03.1 |
| /setup/terms | S2 | `school.manage` | Sessions and terms. Figma A03.2 |
| /setup/classes | S2 | `school.manage` | Classes with arms, subjects per level. Figma A03.3 |
| /setup/grading | S2 | `school.manage` | Default grade bands and rubric levels |
| /setup/notifications | S2 | `school.manage` | On/off per notification type |
| /setup/assignments | S3 | `school.manage` | Class teacher per arm, teacher per subject per arm. Figma A03.4 |
| /pupils | S3 | `pupils.view` | Pupil list: search, level / new filters, 50 a page. Figma A05.1 |
| /pupils/new | S3 | `pupils.edit` | Add pupil with first guardian and photo. Figma A05.4 |
| /pupils/[id] | S3 | `pupils.view` | Pupil profile, guardians, siblings, subjects, QR codes. Figma A05.2 |
| /pupils/[id]/edit | S3 | `pupils.edit` | Edit pupil and photo. Figma A05.5 |
| /pupils/guardians | S3 | `pupils.view` | Every guardian |
| /pupils/families | S3 | `pupils.view` | Family cards with their QR codes |
| /pupils/import | S3 | `pupils.edit` | CSV import: check, then import. Figma A05.3 |
| /staff, /staff/new, /staff/[id] | S3 | `staff.manage` | Staff list, add, edit. Figma A19.1 / A19.2 (no pay) |
| /admissions | S4 | `admissions.view` | Pipeline: Received / Test scheduled / Admitted columns, status chips, search. Figma A11.d1 / A11.m1 |
| /admissions/new | S4 | `admissions.manage` | Registrar enters an application |
| /admissions/[id] | S4 | `admissions.view` (buttons need `admissions.manage`) | Application, schedule test, assessment, admit, decline, reopen. Figma A11.d2 / A11.m2 |
| /admissions/[id]/edit | S4 | `admissions.manage` | Correct an application (not once admitted) |
| /setup/admissions | S4 | `school.manage` | Online form on/off, top-of-form line, the link to share |
| /apply/[slug] | S4 | public; works only when the school has switched the form on | Online application form in the school's look |
| /apply/[slug]/done | S4 | public | "Application received" with the reference |
| /calendar | S5 | signed in (staff see all events; others see approved events for parents) | Month view, agenda on phones. Figma A13.d1 / A13.m1 |
| /calendar/events | S5 | signed in | Events of a month as a list; Pending filter for staff |
| /calendar/new, /calendar/[id] | S5 | `calendar.manage` | Add, edit, delete an event. Figma A13.d2 / A13.m2 |
| /calendar/approval | S5 | `calendar.approve` or `calendar.manage` | Events waiting for approval |
| /calendar/import | S5 | `calendar.manage` | CSV or .ics import: check, then import |
| /calendar/open-days | S5 | `calendar.manage` | Open days of a month; tick by hand when the calendar is not used |
| /setup/calendar | S5 | `school.manage` | "Use the calendar for open days" switch |
| /gate | S6 | `attendance.gate` | Phone gate scanner: camera QR or School ID → family → Arrived / Leaving. Figma A06 Gate |
| /attendance | S6 | `attendance.view` | Attendance monitor: totals, classes and register status, live gate feed. Figma A06.5 / A06.m5 |
| /attendance/absentees | S6 | `attendance.view` | Absent and half-day pupils of a day, with Correct links. Figma A06.8 |
| /attendance/register | S6 | `attendance.take` (own classes) | Class register, morning and afternoon; save or confirm. Figma A06.7 / A06.m7 |
| /attendance/corrections, /attendance/corrections/new | S6 | `attendance.correct` | Corrections list; find a pupil and day, new mark and reason. Figma A06.10 / A06.11 |
| /setup/attendance | S6 | `school.manage` | Time zone, Late after, School day ends at |
| /results | S7 | `scores.enter`, `results.approve` or `results.edit_any` | Score entry list: your class and subject sheets, class comments. Figma A07.8 |
| /results/entry?arm=&subject= | S7 | the same, plus the sheet check in `access.ts` | Score sheet: marks, live totals, grades, comments; save draft or submit. Figma A07.1 / A07.m1 |
| /results/class-comment?arm= | S7 | edit: class teacher of the arm or `results.edit_any`; view: `results.approve` | Class teacher comment per pupil. Figma A07.11 |
| /results/approval | S7 | `results.approve` or `results.edit_any` | Class arms with subjects in, average, status; Approve all ready. Figma A07.2 |
| /results/approval/[armId] | S7 | the same | Subjects, Approve, Reopen with a reason, approval history. Figma A07.12 |
| /results/approval/[armId]/head-comments | S7 | the same | Head of School comment per pupil |
| /results/schemes, /results/schemes/[level] | S7 | `school.manage` | Report schemes per level: components, grade bands, pass mark. Figma A07.4–A07.6 |
| /results/reports?term= | S8 | `reports.print`, `results.approve`, `results.edit_any`, or class teacher (own arms) | Report cards per class: layout, approved or preview, Print class. Figma A07.13 |
| /results/reports/[armId]?term= | S8 | the same, for that arm | The class's pupils with days present, average, grade and a link to each card |
| /print/report-cards?arm=&term=&pupil= | S8 | the same; a whole class only once approved | A4 report cards outside the menu, Print or save as PDF. Figma A07.3, A07.3b, A07.3c, A07.18 |
| /fees?term=&tab=&q=&payment= | S9 | `fees.view`, `payments.record` or `fees.override`; tiles and session totals only with `fees.view` | Fees and payments: tabs All invoices / To confirm / Overdue / Receipts, Issue invoices. Figma A08 |
| /fees/items | S9 | `fees.items` or `fees.view` | Fee items and fee settings. Figma A08.4 / A08.m3 |
| /fees/items/new, /fees/items/[id] | S9 | `fees.items` | Add or edit a fee item |
| /fees/invoices/[id] | S9 | as /fees; each form checks its own permission | Invoice: items, payments, record / confirm / reverse, adjustments, instalments, fee block. Figma A08.2 / A08.m2 |
| /print/receipts/[id] | S9 | as /fees | A4 receipt, Print or save as PDF. Figma A08.3 / A08.m4 |
| /notices?sent= | S10 | `notices.send` or `messages.view` | Sent notices with results. Figma A14 Broadcast |
| /notices/new | S10 | `notices.send` | New broadcast. Figma A14.d2 / A14.m2 |
| /notices/log?tab=&type= | S10 | `messages.view` | Queue and log: every message with its result; Try again on failures |
| /setup/notifications | S2, S10 | `school.manage` | S10 adds the channels card (SMS / WhatsApp via Termii, encrypted key) and the absence send time |
| /attendance/absentees | S6, S10 | `attendance.view` | S10 adds the Caring message column and Send absence notices |
| /parent, /parent/results, /parent/attendance, /parent/fees, /parent/notices, /parent/more (`?child=`) | S11 | `portal.view`, own children only | Parent portal. Figma A09 |
| /print/child-card?child=&term= | S11 | `portal.view`, own child, not fee blocked | A4 report card for a parent |
| /results/links?term=, /results/links/new, /results/links/[id] | S11 | `result_links.view` (create, copy, send: `result_links.manage`) | Result links. Figma A07.15–17 |
| /r/[token] | S11 | public; last four phone digits, then a 30-minute pass | A parent's result link |
| /transport | S12 | `transport.view`, `.manage` or `.assign` | Routes overview. Figma A12.d1 |
| /transport/routes/new, /transport/routes/[id] | S12 | new: `transport.manage`; detail: as /transport | Route: stops, pupils, bus and driver. Figma A12.d2 |
| /transport/vehicles, /transport/crew (`?edit=`) | S12 | as /transport (edit: `transport.manage`) | Buses; drivers and assistants. Figma A12.d3 / A12.d4 |
| /transport/zones?edit= | S12 | as /transport, or `transport.fees` | Zones; fees and the mid-term rule only with `transport.fees`. Figma A12.d5 |
| /transport/assignments | S12 | as /transport (assign: `transport.assign`) | Pupil assignment. Figma A12.d6 |
| /transport/mid-term | S12 | `transport.midterm`, or `fees.view` + `transport.view` | Mid-term join or leave. Figma A12.d7 |

| /practice, /practice/learn | S15 | signed in to Practice (own cookie) | Learner home and practice mode. Figma Q02, Q03 |
| /practice/sign-in, /sign-up, /forgot, /reset | S15 | public | Practice accounts (email + password). Figma Q01 |
| /practice/team/questions (+ /new, /[id]), /formats, /import, /passages, /schools | S15 | Practice editor | The central question bank. Figma Q07–Q09, Q12 |
| /practice/mocks, /practice/exam/[id], /practice/results (+ /[id]), /practice/redeem | S16 | signed in to Practice | Mock exams, the timed exam, results and review, redeem a code. Figma Q04–Q06 |
| /practice/team/mocks, /practice/team/codes | S16 | Practice editor | Mock builder; code batches. Figma Q10 |
| /results/practice | S16 | report-card access (`reports.print`, `results.approve`, `results.edit_any` or `scores.enter`); rows by class / subject | Practice results, view only. Figma A17.4 |
| /promotion, /promotion/review (+ /[armId]), /promotion/rules, /promotion/history | S14 | `promotion.view` (rules editing: `school.manage`) | Promotion run, class review, rules per level and "moves to", history. Figma A10.d1, A10.d2 |
| /data/import, /data/imports | S17 | `data.import` | Import past results (template, check rows, import); import history with Undo. Figma A18.3, A18.5, A18.6 |
| /pupils/[id] (Past results section) | S17 | `pupils.view` | Imported past results per session and term, read only |

## Server actions

| Action | File | Added in | Permission | Audit record | Purpose |
|---|---|---|---|---|---|
| signInAction | src/features/auth/actions.ts | passwords | none; rate limited per identifier and network | `auth.signed_in`; `auth.locked` after 10 wrong passwords | Sign in with username, email or School ID + password; asks which school if two match |
| acceptInvitationAction | src/features/auth/actions.ts | passwords | the invitation link | `auth.invitation_accepted` | Set the first password (uses the link), sign in |
| forgotPasswordAction | src/features/auth/actions.ts | passwords | none; rate limited per identifier and network | — | Email reset links after the response; same answer always |
| resetPasswordAction | src/features/auth/actions.ts | passwords | the reset link | `auth.password_reset` | Set a new password (uses the link), sign out everywhere, sign in |
| changePasswordAction | src/features/auth/actions.ts | passwords | signed in; current password; rate limited | `auth.password_changed` | Change your password; other devices signed out |
| signOutAction | src/features/auth/actions.ts | S1 | signed in | `auth.signed_out` | Sign out this device |
| revokeSessionAction | src/features/auth/actions.ts | S1 | signed in, own session only | `auth.signed_out` | Sign out one of your other devices |
| revokeOtherSessionsAction | src/features/auth/actions.ts | S1 | signed in | `auth.signed_out` | Sign out everywhere else |
| inviteUserAction | src/features/users/actions.ts | S1, passwords | `users.manage` | `user.invited`, `auth.invitation_sent` | Add a staff member or parent (name, email, username, groups); optionally email the invitation |
| sendInvitationAction, resendInviteAction | src/features/users/actions.ts | passwords | `users.manage`; 5 per person per hour | `auth.invitation_sent` | Send a new invitation (cancels the old link); only for people without a password |
| inviteAllWaitingAction | src/features/users/actions.ts | passwords | `users.manage` | `auth.invitation_sent` each | Invite everyone not invited yet or whose invitation expired |
| addGuardianAccountsAction | src/features/users/actions.ts | passwords | `users.manage` | `parent.account_created`, `parent.group_added` | Invited Parent accounts for guardians with an email (replaces making them at the sign-in page) |
| saveUserGroupsAction | src/features/users/actions.ts | S1 | `users.manage` | `user.groups_changed` (old and new groups) | Set which groups a person is in |
| setUserDisabledAction | src/features/users/actions.ts | S1 | `users.manage` | `user.disabled` / `user.enabled` | Turn an account off (signs them out everywhere) or on |
| enableUserAction | src/features/users/actions.ts | S1 | `users.manage` | `user.enabled` | "Enable" button on the Users table |
| resendInviteAction | src/features/users/actions.ts | S1 | `users.manage` | `user.invite_resent` | "Resend" button on the Users table |
| togglePermissionAction | src/features/permissions/actions.ts | S1 | `users.manage` | `permission.changed` (old and new) | Tick or untick one cell of the matrix |
| resetPermissionsAction | src/features/permissions/actions.ts | S1 | `users.manage` | `permission.reset` | Put the matrix back to the standard defaults |
| saveProfileAction | src/features/setup/actions.ts | S2 | `school.manage` | `school.profile_updated` (changed fields only) | Save the School profile form |
| uploadLogoAction | src/features/setup/actions.ts | S2 | `school.manage` | `school.logo_changed` | Upload a logo (PNG/SVG/JPG, ≤ 2 MB) |
| removeLogoAction | src/features/setup/actions.ts | S2 | `school.manage` | `school.logo_removed` | Remove the logo |
| createSessionAction | src/features/setup/actions.ts | S2 | `school.manage` | `session.created` | New session with three terms |
| updateTermDatesAction | src/features/setup/actions.ts | S2 | `school.manage` | `term.dates_changed` | Change an upcoming or open term's dates |
| openTermAction / closeTermAction | src/features/setup/actions.ts | S2 | `school.manage` | `term.opened` / `term.closed` | Open the next term / close the open one |
| saveClassAction | src/features/setup/actions.ts | S2 | `school.manage` | `class.created` / `class.updated` | Add or edit a class and its arms |
| addSubjectAction / removeSubjectAction | src/features/setup/actions.ts | S2 | `school.manage` | `subject.added` / `subject.removed` | Subjects per level |
| saveGradeBandsAction | src/features/setup/actions.ts | S2 | `school.manage` | `grading.bands_saved` | Replace the grade bands |
| saveRubricAction | src/features/setup/actions.ts | S2 | `school.manage` | `grading.rubric_saved` | Replace the rubric levels |
| setNotificationAction | src/features/setup/actions.ts | S2 | `school.manage` | `notification.switched` | Turn one notification type on or off |
| createPupilAction | src/features/pupils/actions.ts | S3 | `pupils.edit` | `pupil.created` | Add a pupil (issues the School ID, finds or makes the family) |
| updatePupilAction | src/features/pupils/actions.ts | S3 | `pupils.edit` | `pupil.updated` (changed fields), `pupil.photo_changed` / `pupil.photo_removed` | Edit a pupil and their photo |
| setPupilStatusAction | src/features/pupils/actions.ts | S3 | `pupils.edit` | `pupil.withdrawn` / `pupil.reinstated` | Withdraw or reinstate |
| savePupilSubjectsAction | src/features/pupils/actions.ts | S3 | `pupils.edit` | `pupil.subjects_changed` | Subjects the pupil takes (own level only) |
| saveGuardianAction | src/features/pupils/actions.ts | S3 | `pupils.edit` | `guardian.added` / `guardian.updated` | Add or edit a guardian |
| removeGuardianAction | src/features/pupils/actions.ts | S3 | `pupils.edit` | `guardian.removed` | Remove a guardian (never the last) |
| checkImportAction | src/features/pupils/actions.ts | S3 | `pupils.edit` | — (nothing saved) | Check a CSV: ready, problems, duplicates |
| runImportAction | src/features/pupils/actions.ts | S3 | `pupils.edit` | `pupils.imported` (counts) | Import the ready rows |
| saveStaffAction | src/features/staff/actions.ts | S3 | `staff.manage` | `staff.created` / `staff.updated` | Add or edit a staff record |
| saveClassTeacherAction | src/features/staff/actions.ts | S3 | `school.manage` | `assignment.class_teacher` | Set the arms a teacher is class teacher of |
| assignSubjectAction | src/features/staff/actions.ts | S3 | `school.manage` | `assignment.subject` | Teacher teaches a subject in chosen arms |
| removeAssignmentAction | src/features/staff/actions.ts | S3 | `school.manage` | `assignment.subject_removed` | Remove one subject assignment |
| createApplicationAction | src/features/admissions/actions.ts | S4 | `admissions.manage` | `application.created` | Registrar enters an application |
| updateApplicationAction | src/features/admissions/actions.ts | S4 | `admissions.manage` | `application.updated` (changed fields) | Correct an application |
| scheduleTestAction | src/features/admissions/actions.ts | S4 | `admissions.manage` | `application.test_scheduled` | Set the test or interview date and time |
| saveAssessmentAction | src/features/admissions/actions.ts | S4 | `admissions.manage` | `application.assessment_saved` | Test result and notes |
| admitApplicationAction | src/features/admissions/actions.ts | S4 | `admissions.manage` + `pupils.edit` | `application.admitted`, `pupil.created` | Make the pupil (School ID, family, subjects) |
| declineApplicationAction | src/features/admissions/actions.ts | S4 | `admissions.manage` | `application.declined` | Decline, with an optional reason |
| reopenApplicationAction | src/features/admissions/actions.ts | S4 | `admissions.manage` | `application.reopened` | Declined → Received |
| saveAdmissionSettingsAction | src/features/admissions/actions.ts | S4 | `school.manage` | `admissions.settings_changed` | Online form on/off and its top line |
| submitApplicationAction | src/features/admissions/actions.ts | S4 | public (form on; honeypot; 3 per phone per day, 60 per school per hour) | `application.submitted` (actor = guardian name) | A family sends the online form |
| createEventAction / updateEventAction | src/features/calendar/actions.ts | S5 | `calendar.manage` | `event.created` / `event.updated` | Add or edit an event (approver: approved; others: pending) |
| deleteEventAction | src/features/calendar/actions.ts | S5 | `calendar.manage` | `event.deleted` | Delete an event |
| approveEventsAction | src/features/calendar/actions.ts | S5 | `calendar.approve` | `event.approved` | Approve one or several events |
| checkCalendarImportAction | src/features/calendar/actions.ts | S5 | `calendar.manage` | — (nothing saved) | Check a .csv or .ics file |
| runCalendarImportAction | src/features/calendar/actions.ts | S5 | `calendar.manage` | `events.imported` (counts) | Import the ready events |
| setCalendarUsedAction | src/features/calendar/actions.ts | S5 | `school.manage` | `calendar.mode_changed` | Calendar used / not used for open days |
| setOpenDayAction | src/features/calendar/actions.ts | S5 | `calendar.manage` | `open_day.added` / `open_day.removed` | Tick a day open or closed (calendar not used) |
| lookupGateAction | src/features/attendance/actions.ts | S6 | `attendance.gate` | — (nothing saved) | Find the family of a scanned code or School ID |
| recordGateScanAction | src/features/attendance/actions.ts | S6 | `attendance.gate` | — (each mark keeps marked_by and the time) | Arrived or Leaving for the ticked children |
| saveRegisterAction | src/features/attendance/actions.ts | S6 | `attendance.take` (own classes) | `register.saved` / `register.confirmed` (old and new mark per changed pupil) | Save or confirm the class register |
| correctAttendanceAction | src/features/attendance/actions.ts | S6 | `attendance.correct` | `attendance.corrected` (old mark; new mark and reason) | Correct a pupil's mark for a past or today's day |
| saveAttendanceSettingsAction | src/features/attendance/actions.ts | S6 | `school.manage` | `attendance.settings_changed` | Time zone, Late after, School day ends at |
| saveSheetAction | src/features/results/actions.ts | S7 | `scores.enter` (own sheets, not locked) or `results.edit_any` | `scores.saved` (old and new marks per pupil), `scores.submitted`, `results.approval_cleared` | Save a score sheet as a draft or submit it |
| saveCommentsAction | src/features/results/actions.ts | S7 | class teacher of the arm / `results.approve` (head) / `results.edit_any` | `class_comments.saved` / `head_comments.saved` | Class teacher or Head of School comments |
| approveClassAction, approveAllAction | src/features/results/actions.ts | S7 | `results.approve` | `results.approved` | Approve one class, or every class with all subjects in |
| reopenClassAction | src/features/results/actions.ts | S7 | `results.approve` | `results.reopened` (with the reason) | Send every subject of a class back to draft |
| saveSchemeAction | src/features/results/actions.ts | S7 | `school.manage` | `scheme.saved` | Components, grade bands and pass mark of a level |
| saveReportSettingsAction | src/features/reports/actions.ts | S8 | `school.manage` | `report_layout.saved` | Report card layout of a level, subject groups and grade-only subjects |
| saveFeeItemAction, saveFeeSettingsAction | src/features/fees/actions.ts | S9 | `fees.items` | `fee_item.created`, `fee_item.changed`, `fee_settings.changed` | Fee items; weeks before the block, days until due |
| issueInvoicesAction | src/features/fees/actions.ts | S9 | `fees.view` | `invoices.issued` | Invoice every pupil without one for the term; emails parents |
| recordPaymentAction | src/features/fees/actions.ts | S9 | `payments.record` | `payment.recorded` | A parent's bank transfer: reference, amount, date |
| confirmPaymentAction, rejectPaymentAction, reversePaymentAction | src/features/fees/actions.ts | S9 | `payments.confirm` (never the recorder, for confirm) | `payment.confirmed`, `payment.rejected`, `payment.reversed` | Decide a claim; undo a confirmed payment |
| addAdjustmentAction, setInstalmentPlanAction | src/features/fees/actions.ts | S9 | `fees.view` | `invoice.adjusted`, `instalment_plan.approved` | Discount / scholarship / waiver / credit / late fee; instalment plan |
| overrideFeeBlockAction | src/features/fees/actions.ts | S9 | `fees.override` | `fee_block.overridden` | Lift the fee block for a pupil |
| sendBroadcastAction | src/features/notices/actions.ts | S10 | `notices.send` | `broadcast.sent` | Send an important notice to all parents, levels or classes |
| saveDeliverySettingsAction | src/features/notices/actions.ts | S10 | `school.manage` | `messaging.settings_changed` | SMS / WhatsApp on or off, Termii sender ID and key, absence send time |
| sendAbsenceNoticesAction | src/features/notices/actions.ts | S10 | `attendance.view` | `absence_notices.sent` | Send today's absence messages now |
| retryMessageAction | src/features/notices/actions.ts | S10 | `messages.view` | `message.retried` | Try a failed message again |
| signInWithLinkAction | src/features/auth/actions.ts | S11 | the emailed token | sign-in | Finish signing in from the button page |
| claimPaymentAction | src/features/portal/actions.ts | S11 | `portal.view`, own child | `payment.recorded` | A parent enters the bank reference |
| updateMyContactAction | src/features/portal/actions.ts | S11 | `portal.view` | `guardian.contact_changed` | A parent changes their phone or email |
| createResultLinksAction | src/features/result-links/actions.ts | S11 | `result_links.manage` | `result_links.created` | One link per pupil of a class |
| revokeResultLinkAction | src/features/result-links/actions.ts | S11 | `result_links.view` | `result_link.revoked` | Stop a link |
| unlockResultLinkAction, reissueResultLinkAction, shareResultLinkAction | src/features/result-links/actions.ts | S11 | `result_links.manage` | `result_link.unlocked`, `result_link.reissued`, event `shared` | Unlock, new link, open WhatsApp |
| checkLinkDigitsAction | src/features/result-links/actions.ts | S11 | public | link events | The four-digit check; sets the pass cookie |
| saveVehicleAction, saveCrewAction, saveZoneAction, saveRouteAction | src/features/transport/actions.ts | S12 | `transport.manage` | `vehicle.*`, `bus_crew.*`, `zone.added` / `zone.renamed`, `route.*` | Buses, crew, zones, routes |
| addStopAction, moveStopAction, removeStopAction | src/features/transport/actions.ts | S12 | `transport.manage` | `route_stop.added`, `.moved`, `.removed` | Stops on a route |
| saveZoneFeeAction, saveMidTermRuleAction | src/features/transport/actions.ts | S12 | `transport.fees` | `zone.fee_changed`, `transport.mid_term_rule_changed` | Zone fee per term; mid-term rule |
| assignPupilAction, endAssignmentAction | src/features/transport/actions.ts | S12 | `transport.assign` | `transport.assigned`, `transport.moved`, `transport.ended` | Put a pupil on a bus, move them, take them off |
| addMidTermChangeAction | src/features/transport/actions.ts | S12 | `transport.midterm` | `transport.mid_term_line` | Mid-term charge or credit on the invoice |

| signUpAction, signInAction, signOutAction, forgotAction, resetAction, chooseFormatAction, answerAction, flagAction | src/features/practice/actions.ts | S15 | Practice account (learners) | — | Practice sign-in and practice mode |
| openPracticeAction | src/features/practice/actions.ts | S15 | `portal.view`, own child, school connected | — | One-time link into Practice as the child (5 min, once) |
| saveQuestionAction, setStatusAction, closeReportsAction, imageAction, saveFormatAction, savePassageAction, checkImportAction, runImportAction, schoolLinkAction | src/features/practice/actions.ts | S15 | Practice editor (`assertEditor`) | import batch with the editor's name | The question bank, import and school link |
| redeemAction, startMockAction, examAction, tabLeaveAction | src/features/practice/mock-actions.ts | S16 | Practice account (learners) | — | Redeem a code; start, answer, flag and submit a mock; count tab leaves |
| buildMockAction, mockStatusAction, deleteMockAction, createBatchAction, revokeBatchAction | src/features/practice/mock-actions.ts | S16 | Practice editor (`assertEditor`) | — | Mock builder and code batches |
| proposalAction, nextArmAction, confirmClassAction | src/features/promotion/actions.ts | S14 | promotion.manage | promotion.proposed, .arm_changed, .class_confirmed | Make or update the proposal; arm for next session; confirm a class |
| outcomeAction, applyAction, undoAction, lockAction | src/features/promotion/actions.ts | S14 | promotion.decide (Director) | promotion.outcome_changed, .applied, .undone, .locked | Change an outcome with a reason; apply, undo, lock |
| levelRuleAction, stepAction | src/features/promotion/actions.ts | S14 | school.manage | promotion.rule_changed, .step_changed | Pass mark and required subjects per level; where each class moves to |
| checkHistoryAction, runHistoryAction, undoHistoryAction | src/features/history/actions.ts | S17 | data.import | history.imported, history.import_undone | Check a past-results file (nothing saved), import it, undo an import |

## Route handlers (HTTP endpoints)

| Method | Path | Added in | Permission | Purpose |
|---|---|---|---|---|
| GET | /auth/link?token=… | S1 (removed in S11; the page removed with passwords) | — | Emailed sign-in links no longer exist |
| GET | /parent/photo?child=, /r/[token]/photo | S11 | own child; a valid link pass | The child's photo |
| GET | /pupils/[id]/photo | S3 | `pupils.view` (own school only) | The pupil's photo; 404 if none |
| GET | /pupils/import/template | S3 | `pupils.edit` | The import template CSV |
| GET | /apply/[slug]/logo | S4 | public | The school's logo on the online application form |
| GET | /calendar/import/template | S5 | `calendar.manage` | The calendar CSV template with a filled-in first term |
| GET | /attendance/absentees/export?day= | S6 | `attendance.view` | The absentees of a day as CSV |
| GET | /school/logo | S2 | signed in (own school only) | The school's logo; strict CSP and nosniff so an SVG cannot run scripts; 401 / 404 otherwise |
| GET, POST | /jobs/tick | S10 | `Authorization: Bearer <CRON_SECRET>` | The message tick for every school (absence messages, reminders, sends and retries); from S16 it also submits Practice mocks whose time ran out. Call every 5 minutes. 503 without CRON_SECRET, 401 with a wrong one |

| GET | /practice/enter?token= | S15 | a parent's one-time link | Signs the browser in to Practice as the pupil |
| GET | /practice/image/[id] | S15 | signed in to Practice (learners: live questions) | A question's diagram |
| GET | /practice/team/import/template | S15 | Practice editor | The question import CSV template |
| GET | /results/practice/export | S16 | same as /results/practice | CSV of the Practice results the person may see |
| GET | /data/import/template, /data/imports/[id]/file | S17 | `data.import` | The past-results template; an imported file, to download again |
| GET | /health/check | S17 | public (no school data) | JSON for an uptime checker: 200 when the database answers and (in production) the tick ran in the last 15 minutes, 503 otherwise. No cache |

## Command line

| Command | Added in | Purpose |
|---|---|---|
| `npm run admin:create -- you@example.com "Your Name" [school-slug]` | S1 | Make (or re-enable) an Administrator and print a one-time invitation link (30 days) to choose a password. Audited as `user.admin_created` and `auth.invitation_sent` |
| `npm run practice:editor -- you@example.com "Your Name"` | S15 | Make a Practice team editor and print a 24-hour link to choose a password |
| `npm run backup -- [folder]` | S17 | Encrypted backup of `BACKUP_DATABASE_URL` (or `DATABASE_URL`) with `BACKUP_PASSPHRASE`, plus a row-count file. Needs pg_dump 17 or newer |
| `npm run restore -- <file> <empty database URL>` | S17 | Restore a backup into an empty database and check every table's row count |
| `npm run backup:drill` | S17 | Backup → restore into a new database → check → drop it. Record the result in docs/operations/restore-drills.md |
| `npm run test:load` | S17 | The 6× load test (2,100 pupils in six schools). Runs in the "Load test" workflow |
