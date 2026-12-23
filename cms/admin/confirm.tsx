import {
  createContext,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  Archive,
  Check,
  CircleAlert,
  Globe,
  Trash2,
  Undo2,
  ShieldCheck,
  UserMinus,
  X,
} from "lucide-react";
import { Button } from "./ui";

const icons = {
  delete: Trash2,
  archive: Archive,
  restore: Undo2,
  publish: Globe,
  discard: CircleAlert,
  revoke: UserMinus,
  grant: ShieldCheck,
  accept: Check,
  reject: X,
};
type Request = {
  kind: keyof typeof icons;
  title: string;
  description: ReactNode;
  label: string;
  onConfirm: () => void | Promise<unknown>;
};
const ConfirmContext = createContext<((request: Request) => void) | null>(null);

export function useConfirm() {
  const request = useContext(ConfirmContext);
  if (!request) throw Error("Missing ConfirmationProvider");
  return request;
}
export function ConfirmationProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<Request>();
  return (
    <ConfirmContext.Provider value={setRequest}>
      {children}
      {request && (
        <ConfirmationDialog {...request} close={() => setRequest(undefined)} />
      )}
    </ConfirmContext.Provider>
  );
}

function ConfirmationDialog({
  kind,
  title,
  description,
  label,
  onConfirm,
  close,
}: Request & { close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const Icon = icons[kind];
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  async function submit() {
    if (pending) return;
    setPending(true);
    setError("");
    try {
      await onConfirm();
      close();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Operația nu a reușit.");
      setPending(false);
    }
  }
  return (
    <dialog
      ref={ref}
      className="confirmation"
      data-kind={kind}
      role="alertdialog"
      aria-labelledby="confirm-title"
      aria-describedby="confirm-description"
      onCancel={(e) => {
        e.preventDefault();
        if (!pending) close();
      }}
    >
      <div className="confirm-symbol" aria-hidden="true">
        <Icon />
      </div>
      <h2 id="confirm-title">{title}</h2>
      <div id="confirm-description">{description}</div>
      {error && <p role="alert">{error}</p>}
      <div className="confirm-actions">
        <Button disabled={pending} onClick={close}>
          Anulează
        </Button>
        <Button
          className="confirm-submit"
          variant="primary"
          disabled={pending}
          onClick={submit}
        >
          {pending ? "Se aplică…" : label}
        </Button>
      </div>
      <Button
        className="confirm-close"
        variant="ghost"
        aria-label="Închide"
        disabled={pending}
        onClick={close}
      >
        <X />
      </Button>
    </dialog>
  );
}

export const discardChanges = (onConfirm: () => void): Request => ({
  kind: "discard",
  title: "Renunți la modificări?",
  description: "Dacă închizi editorul, vei pierde modificările nesalvate.",
  label: "Renunță la modificări",
  onConfirm,
});
