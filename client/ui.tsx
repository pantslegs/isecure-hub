import { useEffect, useRef, type ReactNode } from "react";
import {
  ShieldCheck,
  KeyRound,
  ScanLine,
  LockKeyhole,
  Check,
  X,
  Shield,
  FileKey2,
  MailCheck,
} from "lucide-react";
export function Brand() {
  return (
    <span className="brand">
      <span className="brandmark">
        <ShieldCheck size={24} />
      </span>
      <span>
        iSecure <b>Hub</b>
      </span>
    </span>
  );
}
export function Emblem() {
  return (
    <div className="emblem" aria-hidden="true">
      <div className="ripple r1" />
      <div className="ripple r2" />
      <div className="ripple r3" />
      <span className="float-key">
        <KeyRound />
      </span>
      <span className="float-scan">
        <ScanLine />
      </span>
      <span className="float-lock">
        <LockKeyhole />
      </span>
      <div className="shield-shadow">
        <Shield className="shieldshape" strokeWidth={1} />
        <Check className="shieldtick" strokeWidth={4} />
      </div>
    </div>
  );
}
export function Art({ variant = 0 }: { variant?: number }) {
  const Icon = variant % 2 ? FileKey2 : MailCheck;
  return (
    <div className={"art art" + (variant % 2)} aria-hidden="true">
      <span />
      <span />
      <Icon size={42} strokeWidth={1.4} />
    </div>
  );
}
export function Modal({
  title,
  close,
  children,
  wide = false,
}: {
  wide?: boolean;
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!,
      previous = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      if (previous instanceof HTMLElement) previous.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={wide ? "wide-editor" : undefined}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div className="row between">
        <h2>{title}</h2>
        <button onClick={close} className="icon" aria-label="Close dialog">
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}
export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>;
}
export function Intro({ title, desc }: { title: string; desc?: string }) {
  return (
    <div className="intro">
      <h1>{title}</h1>
      {desc && <p>{desc}</p>}
    </div>
  );
}
