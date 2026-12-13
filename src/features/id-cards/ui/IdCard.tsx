// One pupil ID card, front or back, in the school's design (Figma A05.6: options A Classic,
// B Bold, C Landscape; nodes 2137:770–862). Drawn at the Figma size (300 × 476 px, or 476 × 300
// for Landscape) and scaled to a real card (CR80, 54 × 85.6 mm) by the .fit box when printed.
// Positions are copied from Figma, so the card matches the design exactly.
// S23: kind="staff" prints the same designs for staff (position in place of the class, Staff ID
// in place of the School ID); only the words change.
import { Icon } from "@/components/Icon/Icon";
import type { CardSchoolInfo } from "../service";
import type { CardDesign } from "../rules";
import styles from "./id-card.module.css";

export type CardPerson = {
  name: string;
  initials: string;
  schoolId: string;
  className: string;
  photoUrl: string | null;
  qrSvg: string | null;
};

type Props = { design: CardDesign; side: "front" | "back"; school: CardSchoolInfo; pupil: CardPerson; kind?: "pupil" | "staff" };

// The school's word for short headings: "WAKEFIELD" from the short name, else the first word.
function shortWord(school: CardSchoolInfo) {
  return (school.shortName || school.name.split(" ")[0] || "").toUpperCase();
}

function Logo({ school, className }: { school: CardSchoolInfo; className: string }) {
  return (
    <div className={className}>
      {/* eslint-disable-next-line @next/next/no-img-element -- the school's own logo route */}
      {school.logoUrl ? <img src={school.logoUrl} alt="" className={styles.logoImg} /> : <Icon name="school" size={24} />}
    </div>
  );
}

function Photo({ pupil, className }: { pupil: CardPerson; className: string }) {
  return (
    <div className={className}>
      {/* eslint-disable-next-line @next/next/no-img-element -- the pupil's photo route */}
      {pupil.photoUrl ? <img src={pupil.photoUrl} alt="" className={styles.photoImg} /> : <span>{pupil.initials}</span>}
    </div>
  );
}

function Qr({ pupil, className }: { pupil: CardPerson; className: string }) {
  return pupil.qrSvg ? <div className={className} dangerouslySetInnerHTML={{ __html: pupil.qrSvg }} /> : <div className={className} />;
}

const returnLine = (s: CardSchoolInfo) => [s.name, s.address, s.phone].filter(Boolean).join(", ");

export function IdCard({ design, side, school, pupil, kind = "pupil" }: Props) {
  const landscape = design === "landscape";
  const staffCard = kind === "staff";
  const idLabel = staffCard ? "STAFF ID" : "SCHOOL ID";
  return (
    <div className={`${styles.fit} ${landscape ? styles.fitLandscape : ""}`}>
      <div className={`${styles.card} ${landscape ? styles.landscape : ""} ${design === "bold" && side === "back" ? styles.inverse : ""}`} aria-label={`${pupil.name}, ID card ${side}`}>
        {design === "classic" && side === "front" && (
          <>
            <div className={styles.aBand}>
              <Logo school={school} className={styles.aLogo} />
              <div className={styles.aBrand}>
                <p className={styles.aSchool}>{school.name}</p>
                <p className={styles.aKind}>{staffCard ? "STAFF IDENTITY CARD" : "PUPIL IDENTITY CARD"}</p>
              </div>
            </div>
            <Photo pupil={pupil} className={`${styles.photo} ${styles.aPhoto}`} />
            <p className={styles.aName}>{pupil.name}</p>
            <p className={styles.aClass}>{pupil.className}</p>
            <div className={styles.aDetails}>
              <Field label={idLabel} value={pupil.schoolId} />
              <Field label="VALID TO" value={school.validTo} />
            </div>
            <div className={styles.aFoot}>{school.session ? `Session ${school.session} · ` : ""}Scan the back at the gate</div>
          </>
        )}
        {design === "classic" && side === "back" && (
          <>
            <p className={styles.aGate}>GATE PASS</p>
            <Qr pupil={pupil} className={styles.aQr} />
            <p className={styles.aHold}>Hold this side to the gate scanner</p>
            <p className={styles.aId}>{pupil.schoolId}</p>
            <div className={styles.aRule} />
            <p className={styles.aReturn}>If found, please return to {returnLine(school)}</p>
            {school.headName && <p className={styles.aHead}>{school.headName} · Head of School</p>}
          </>
        )}
        {design === "bold" && side === "front" && (
          <>
            <div className={styles.bBand} />
            <div className={styles.bBrand}>
              <Logo school={school} className={styles.bLogo} />
              <p>{shortWord(school)}</p>
            </div>
            <p className={styles.bKind}>{staffCard ? "STAFF" : "PUPIL"}</p>
            <Photo pupil={pupil} className={`${styles.photo} ${styles.bPhoto}`} />
            <p className={styles.bName}>{pupil.name}</p>
            <p className={styles.bClass}>{pupil.className}</p>
            <div className={styles.bDetails}>
              <Field label={idLabel} value={pupil.schoolId} />
              <Field label="VALID TO" value={school.validTo} />
            </div>
            <Qr pupil={pupil} className={styles.bQrSmall} />
          </>
        )}
        {design === "bold" && side === "back" && (
          <>
            <p className={styles.bScan}>SCAN TO ENTER</p>
            <Qr pupil={pupil} className={styles.bQr} />
            <p className={styles.bWho}>
              {pupil.name} · {pupil.schoolId}
            </p>
            <div className={styles.bAddress}>
              <p>{school.name}</p>
              {school.address && <p>{school.address}</p>}
              {school.phone && <p>{school.phone}</p>}
            </div>
            <p className={styles.bProperty}>Property of the school. Report loss to the office.</p>
          </>
        )}
        {landscape && side === "front" && (
          <>
            <div className={styles.cBand} />
            <Logo school={school} className={styles.cLogo} />
            <Photo pupil={pupil} className={`${styles.photo} ${styles.cPhoto}`} />
            <p className={styles.cWord}>{shortWord(school)}</p>
            <p className={styles.cKind}>{staffCard ? "STAFF ID" : "PUPIL ID"}</p>
            <p className={styles.cName}>{pupil.name}</p>
            <p className={styles.cClass}>{pupil.className}</p>
            <div className={styles.cDetails}>
              <Field label={idLabel} value={pupil.schoolId} />
              <Field label="VALID TO" value={school.validTo} />
            </div>
            <Qr pupil={pupil} className={styles.cQr} />
            <div className={styles.cGate}>
              <p>GATE PASS</p>
              <p>Scan at entry</p>
            </div>
          </>
        )}
        {landscape && side === "back" && (
          <>
            <p className={styles.cSchool}>{school.name}</p>
            <p className={styles.cContact}>{[school.address, school.phone].filter(Boolean).join(" · ")}</p>
            <p className={styles.cText}>
              {staffCard
                ? "This card belongs to the staff member named on the front. If found, return it to the school office."
                : "This card belongs to the pupil named on the front. It gives entry through the school gate. If found, return it to the school office."}
            </p>
            {school.headName && <p className={styles.cHead}>{school.headName}</p>}
            <div className={styles.cRule} />
            <p className={styles.cHeadRole}>Head of School</p>
            <Qr pupil={pupil} className={styles.cQrBack} />
            <p className={styles.cBackup}>Backup gate pass</p>
          </>
        )}
      </div>
    </div>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className={styles.field}>
      <p className={styles.fieldLabel}>{label}</p>
      <p className={styles.fieldValue}>{value}</p>
    </div>
  );
}
