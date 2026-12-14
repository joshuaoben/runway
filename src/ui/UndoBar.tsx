import { Button } from "./Button";

export interface UndoBarProps {
  message: string;
  onUndo: () => void;
  onDismiss: () => void;
}

/** Stays until the person acts; it never dismisses itself on a timer. */
export function UndoBar({ message, onUndo, onDismiss }: UndoBarProps) {
  return (
    <div className="rw-undo" role="status">
      <span>{message}</span>
      <span>
        <Button size="small" onClick={onUndo}>
          Undo
        </Button>{" "}
        <Button size="small" variant="ghost" onClick={onDismiss} aria-label="Dismiss">
          Dismiss
        </Button>
      </span>
    </div>
  );
}
