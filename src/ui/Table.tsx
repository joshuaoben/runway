import type { ReactNode } from "react";

export interface Column<T> {
  key: string;
  header: string;
  render: (row: T) => ReactNode;
  align?: "right";
}

export interface TableProps<T> {
  caption: string;
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  /** Row buttons such as Edit and Delete, placed in the last column. */
  actions?: (row: T) => ReactNode;
}

/** A data table that turns into stacked labelled rows on a phone, so it never scrolls sideways. */
export function Table<T>({ caption, columns, rows, rowKey, actions }: TableProps<T>) {
  return (
    <div className="rw-table-wrap">
      <table className="rw-table">
        <caption className="rw-visually-hidden">{caption}</caption>
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column.key} scope="col" className={column.align === "right" ? "rw-right" : undefined}>
                {column.header}
              </th>
            ))}
            {actions ? (
              <th scope="col" className="rw-actions">
                <span className="rw-visually-hidden">Actions</span>
              </th>
            ) : null}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={rowKey(row)}>
              {columns.map((column) => (
                <td key={column.key} data-label={column.header} className={column.align === "right" ? "rw-right rw-num" : undefined}>
                  {column.render(row)}
                </td>
              ))}
              {actions ? <td className="rw-actions">{actions(row)}</td> : null}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
