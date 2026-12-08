// The application fields, shared by the registrar's form and the public online form so both
// ask for the same things. Figma A11.d2 "Applicant and family" (2055:209) shows these fields;
// the form layout itself has no frame (docs/DESIGN-GAPS.md).
import { Input } from "@/components/Input/Input";
import { Select } from "@/components/Select/Select";
import styles from "@/features/pupils/ui/people.module.css";

export type ApplicationValues = {
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  gender: string;
  classId: string | null;
  previousSchool: string;
  homeAddress: string;
  guardianName: string;
  guardianRelationship: string;
  guardianPhone: string;
  guardianEmail: string;
  startDate: string | null;
};

export function ApplicationFields({
  classes,
  values,
  forParents = false,
}: {
  classes: { id: string; name: string }[];
  values?: ApplicationValues;
  forParents?: boolean;
}) {
  return (
    <>
      <section className={styles.card} aria-labelledby="child-title">
        <h2 id="child-title" className={styles.cardTitle}>
          {forParents ? "Your child" : "Applicant"}
        </h2>
        <div className={styles.fieldGrid}>
          <Input label="First name" name="firstName" defaultValue={values?.firstName} required autoComplete="off" maxLength={60} />
          <Input label="Last name" name="lastName" defaultValue={values?.lastName} required autoComplete="off" maxLength={60} />
          <Input label="Date of birth" name="dateOfBirth" type="date" defaultValue={values?.dateOfBirth} required />
          <Select
            label="Gender"
            name="gender"
            placeholder="Select"
            defaultValue={values?.gender}
            options={[
              { value: "female", label: "Female" },
              { value: "male", label: "Male" },
            ]}
            required
          />
          <Select
            label="Applying for"
            name="classId"
            placeholder="Select a class"
            defaultValue={values?.classId ?? undefined}
            options={classes.map((c) => ({ value: c.id, label: c.name }))}
            required
          />
          <Input
            label="Wanted start date"
            name="startDate"
            type="date"
            defaultValue={values?.startDate ?? undefined}
            helper="Leave empty if not sure."
          />
          <div className={styles.wide}>
            <Input label="Previous school" name="previousSchool" defaultValue={values?.previousSchool} maxLength={200} helper="Leave empty if none." />
          </div>
          <div className={styles.wide}>
            <Input label="Home address" name="homeAddress" defaultValue={values?.homeAddress} maxLength={300} />
          </div>
        </div>
      </section>

      <section className={styles.card} aria-labelledby="guardian-title">
        <h2 id="guardian-title" className={styles.cardTitle}>
          {forParents ? "Parent or guardian" : "Guardian"}
        </h2>
        <div className={styles.fieldGrid}>
          <Input label="Full name" name="guardianName" defaultValue={values?.guardianName} required autoComplete={forParents ? "name" : "off"} maxLength={100} />
          <Input label="Relationship" name="guardianRelationship" defaultValue={values?.guardianRelationship} placeholder="Mother" maxLength={40} />
          <Input
            label="Phone"
            name="guardianPhone"
            type="tel"
            defaultValue={values?.guardianPhone}
            required
            autoComplete={forParents ? "tel" : "off"}
            helper={forParents ? "The school will call this number." : "If this number is already on file, the child joins that family."}
          />
          <Input label="Email" name="guardianEmail" type="email" defaultValue={values?.guardianEmail} autoComplete={forParents ? "email" : "off"} />
        </div>
      </section>
    </>
  );
}
