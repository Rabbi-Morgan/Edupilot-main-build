// Usage:
//   <Table
//     caption="Signed-in devices"
//     columns={[
//       { key: "device", header: "Device" },
//       { key: "status", header: "Status", width: 150 },
//     ]}
//     rows={devices}
//     rowKey={(d) => d.id}
//     render={{ status: (d) => <StatusChip tone="success">{d.status}</StatusChip> }}
//   />
// Figma: no Table component on the Components page; built from the table pattern on
// A02 "Gate devices" (2046:413): subtle header row, 12/16 px cell padding, row dividers.
// On narrow screens the table scrolls sideways rather than squashing columns.
import type { ReactNode } from "react";
import styles from "./Table.module.css";

export type TableColumn<Row> = {
  key: keyof Row & string;
  header: string;
  // Fixed width in px. Leave out for the column that should take the spare space.
  width?: number;
  align?: "left" | "right";
};

type TableProps<Row> = {
  caption: string;
  columns: TableColumn<Row>[];
  rows: Row[];
  rowKey: (row: Row) => string;
  // Custom cell content per column key; other columns print the value as text.
  render?: Partial<Record<keyof Row & string, (row: Row) => ReactNode>>;
  empty?: ReactNode;
};

export function Table<Row>({ caption, columns, rows, rowKey, render, empty }: TableProps<Row>) {
  return (
    <div className={styles.wrapper}>
      <table className={styles.table}>
        <caption className="visually-hidden">{caption}</caption>
        <thead>
          <tr>
            {columns.map((column) => (
              <th
                key={column.key}
                scope="col"
                style={{ width: column.width, textAlign: column.align }}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className={styles.empty}>
                {empty ?? "Nothing to show yet."}
              </td>
            </tr>
          ) : (
            rows.map((row) => (
              <tr key={rowKey(row)}>
                {columns.map((column) => {
                  // A custom cell may return null on purpose (e.g. no actions for this
                  // viewer), so only fall back to the raw value when there is no renderer.
                  const custom = render?.[column.key];
                  return (
                    <td key={column.key} style={{ textAlign: column.align }}>
                      {custom ? custom(row) : String(row[column.key] ?? "")}
                    </td>
                  );
                })}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
