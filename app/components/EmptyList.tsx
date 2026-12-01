import { Link } from "react-router";

// A list with no row: the table header stays, an empty goal, the sentence as main text and a button for the first action.
export function EmptyList({ columns, text, action }: { columns: string[]; text: string; action?: { to: string; label: string } }) {
  return (
    <div className="empty-list">
      <table>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c}>{c}</th>
            ))}
          </tr>
        </thead>
      </table>
      <div className="empty-body">
        <span className="empty-goal" aria-hidden="true" />
        <h2>{text}</h2>
        {action && (
          <Link className="button" to={action.to}>
            {action.label}
          </Link>
        )}
      </div>
    </div>
  );
}
