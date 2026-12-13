"use client";
// The component preview. Each section names the Figma node it was built from so you can
// open the two side by side. Sample text is mostly copied from the Figma frames.
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { ApprovalStamp } from "@/components/ApprovalStamp/ApprovalStamp";
import { AuditFooter } from "@/components/AuditFooter/AuditFooter";
import { Avatar } from "@/components/Avatar/Avatar";
import { Button } from "@/components/Button/Button";
import { Checkbox } from "@/components/Checkbox/Checkbox";
import { FilterChips } from "@/components/FilterChips/FilterChips";
import { Icon, type IconName } from "@/components/Icon/Icon";
import { iconMarkup } from "@/components/Icon/icons";
import { Input } from "@/components/Input/Input";
import { Modal } from "@/components/Modal/Modal";
import { NavGroupButton, NavItem, NavSubItem } from "@/components/NavItem/NavItem";
import { SchoolLogo } from "@/components/SchoolLogo/SchoolLogo";
import { OfflineIndicator } from "@/components/OfflineIndicator/OfflineIndicator";
import { Select } from "@/components/Select/Select";
import { StatCard } from "@/components/StatCard/StatCard";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { Table } from "@/components/Table/Table";
import { Tabs } from "@/components/Tabs/Tabs";
import { ToastProvider, useToast } from "@/components/Toast/Toast";
import { ThemeSwitcher } from "./ThemeSwitcher";
import styles from "./gallery.module.css";

export function Gallery() {
  return (
    <ToastProvider>
      <main className={styles.page}>
        <header className={styles.header}>
          <div>
            <h1 className="h1">Components</h1>
            <p className="body-md">
              Built from the Figma Components page (2020:3). See{" "}
              <Link href="/dev/components/app-shell">the AppShell preview</Link> for the layout.
            </p>
          </div>
          <div className={styles.fields}>
            <ThemeSwitcher />
          </div>
        </header>

        <Section title="Button" node="2022:212">
          {(["primary", "secondary", "ghost", "danger"] as const).map((variant) => (
            <div key={variant} className={styles.row}>
              <Button variant={variant}>Button</Button>
              <Button variant={variant} size="sm">Button</Button>
              <Button variant={variant} disabled>Button</Button>
              <Button variant={variant} size="sm" disabled>Button</Button>
            </div>
          ))}
          <div className={styles.row}>
            <Button icon="plus">Add pupil</Button>
            <Button variant="secondary" icon="download" size="sm">Download</Button>
          </div>
        </Section>

        <Section title="Text field (Input)" node="2024:24">
          <div className={`${styles.row} ${styles.fields}`}>
            <Input label="Label" placeholder="Placeholder" helper="Helper text" />
            <Input label="Label" placeholder="Placeholder" helper="Helper text" autoFocus />
            <Input label="Label" defaultValue="Wrong value" error="Error message" />
            <Input label="Label" placeholder="Placeholder" helper="Helper text" disabled />
          </div>
        </Section>

        <Section title="Select" node="none in Figma (gap)">
          <div className={`${styles.row} ${styles.fields}`}>
            <Select
              label="Class"
              placeholder="Choose a class"
              options={[
                { value: "p3a", label: "Primary 3A" },
                { value: "p3b", label: "Primary 3B" },
              ]}
              helper="Helper text"
            />
            <Select label="Term" options={[{ value: "1", label: "First term" }]} error="Error message" />
            <Select label="Session" options={[{ value: "1", label: "2026/2027" }]} disabled />
          </div>
        </Section>

        <Section title="Status chip" node="2022:233">
          <div className={styles.row}>
            <StatusChip tone="neutral">Draft</StatusChip>
            <StatusChip tone="brand">This device</StatusChip>
            <StatusChip tone="success">Paid</StatusChip>
            <StatusChip tone="warning">Pending</StatusChip>
            <StatusChip tone="danger">Overdue</StatusChip>
            <StatusChip tone="info">Awaiting</StatusChip>
          </div>
        </Section>

        <Section title="Table" node="pattern from A02 2046:413">
          <DeviceTable />
        </Section>

        <Section title="Stat card" node="2024:28">
          <div className={styles.row}>
            <StatCard label="Pupils present today" value="331" delta="+4 vs yesterday" />
            <StatCard label="Fees outstanding" value="₦4.2m" delta="12 families" deltaTone="danger" />
          </div>
        </Section>

        <Section title="Avatar" node="2024:33">
          <div className={styles.row}>
            <Avatar name="Grace Adeyemi" />
            <Avatar name="Chiamaka Eze" size={32} />
          </div>
        </Section>

        <Section title="Nav item and nav sub item" node="2024:45, 2115:99">
          <div className={styles.navDemo}>
            <NavItem href="#" icon="home" label="Home" active />
            <NavItem href="#" icon="users" label="Pupils" />
            <NavGroupButton icon="sliders" label="Setup" open controls="gallery-setup" onClick={() => {}} />
            <SchoolLogo name="Wakefield International School" size={28} />
            <NavSubItem href="#" label="Classes" active />
            <NavSubItem href="#" label="Subjects" />
          </div>
        </Section>

        <Section title="Alert banner" node="2024:78">
          <div className={styles.stack}>
            <AlertBanner tone="info" title="Info title">Supporting text explains what happened.</AlertBanner>
            <AlertBanner tone="success" title="Success title">Supporting text explains what happened.</AlertBanner>
            <AlertBanner tone="warning" title="Warning title">Supporting text explains what happened.</AlertBanner>
            <AlertBanner tone="danger" title="Danger title">Supporting text explains what happened.</AlertBanner>
          </div>
        </Section>

        <Section title="Approval stamp, audit footer, offline indicator" node="2024:82, 2024:87, 2024:101">
          <div className={styles.row}>
            <ApprovalStamp>Approved by Mrs Okafor · 7 Dec, 09:14</ApprovalStamp>
            <AuditFooter>Last changed by Grace Adeyemi · 7 Dec 2026, 14:02</AuditFooter>
          </div>
          <div className={styles.row}>
            <OfflineIndicator online lastSynced="14:02" />
            <OfflineIndicator online={false} detail="3 scans waiting" />
          </div>
        </Section>

        <Section title="Tabs" node="2030:126 (pattern on A08, A04)">
          <Tabs
            label="Tabs example"
            items={[
              { href: "#tabs", label: "Users", active: true },
              { href: "#tabs-permissions", label: "Permissions" },
              { href: "#tabs-audit", label: "Audit log" },
            ]}
          />
        </Section>

        <Section title="Filter chips" node="pattern on A04.1 2040:74, A04.3 2040:683">
          <FilterChips
            label="Filter example"
            items={[
              { href: "#chips", label: "All roles", active: true },
              { href: "#chips-director", label: "Director" },
              { href: "#chips-accountant", label: "Accountant" },
            ]}
          />
        </Section>

        <Section title="Checkbox" node="2110:913">
          <div className={styles.row}>
            <Checkbox label="Ticked" defaultChecked />
            <Checkbox label="Not ticked" />
            <Checkbox label="Disabled, ticked" disabled defaultChecked />
            <Checkbox label="Disabled" disabled />
          </div>
        </Section>

        <Section title="Modal and toast" node="none in Figma (gap)">
          <ModalAndToastDemo />
        </Section>

        <Section title="Icons" node="2022:8">
          <div className={styles.icons}>
            {(Object.keys(iconMarkup) as IconName[]).map((name) => (
              <span key={name} className={styles.iconCell}>
                <Icon name={name} size={24} />
                <span className="caption">{name}</span>
              </span>
            ))}
          </div>
        </Section>
      </main>
    </ToastProvider>
  );
}

function Section({ title, node, children }: { title: string; node: string; children: ReactNode }) {
  return (
    <section className={styles.section}>
      <h2 className="h3">
        {title} <span className={styles.node}>Figma {node}</span>
      </h2>
      {children}
    </section>
  );
}

type Device = { id: string; device: string; place: string; signedIn: string; status: string };

const DEVICES: Device[] = [
  { id: "1", device: "Chrome on Windows", place: "Lekki, Lagos", signedIn: "Today, 14:02", status: "This device" },
  { id: "2", device: "Safari on iPhone", place: "Lekki, Lagos", signedIn: "Yesterday, 18:20", status: "Active" },
  { id: "3", device: "Chrome on Android", place: "Abuja", signedIn: "3 days ago", status: "Unrecognised" },
];

function DeviceTable() {
  return (
    <Table
      caption="Signed-in devices"
      columns={[
        { key: "device", header: "Device" },
        { key: "place", header: "Place", width: 170 },
        { key: "signedIn", header: "Signed in", width: 190 },
        { key: "status", header: "Status", width: 150 },
        { key: "id", header: "", width: 110 },
      ]}
      rows={DEVICES}
      rowKey={(d) => d.id}
      render={{
        status: (d) => (
          <StatusChip tone={d.id === "1" ? "brand" : d.id === "2" ? "success" : "danger"}>{d.status}</StatusChip>
        ),
        id: (d) =>
          d.id === "1" ? (
            <Button variant="ghost" size="sm">Current</Button>
          ) : (
            <Button variant={d.id === "3" ? "danger" : "secondary"} size="sm">Sign out</Button>
          ),
      }}
    />
  );
}

function ModalAndToastDemo() {
  const [open, setOpen] = useState(false);
  const toast = useToast();
  return (
    <div className={styles.row}>
      <Button variant="secondary" onClick={() => setOpen(true)}>Open modal</Button>
      <Button variant="secondary" onClick={() => toast({ tone: "success", title: "Payment confirmed", body: "Receipt sent to Mrs Eze." })}>
        Success toast
      </Button>
      <Button variant="secondary" onClick={() => toast({ tone: "danger", title: "Could not save", body: "Check your connection and try again." })}>
        Danger toast
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Sign out this device?"
        actions={
          <>
            <Button variant="danger" onClick={() => setOpen(false)}>Sign out</Button>
            <Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
          </>
        }
      >
        Chrome on Android will need to sign in again.
      </Modal>
    </div>
  );
}
