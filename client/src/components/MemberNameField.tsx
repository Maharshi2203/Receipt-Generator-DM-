import { useEffect, useId, useRef, useState } from "react";
import type { MemberDto } from "@receipt/shared";
import { Field, controlClass } from "./ui";

/** A name box that suggests members. Any other name can still be typed. */
export function MemberNameField({
  members,
  suggest,
  showCity,
  value,
  onChange,
  onPick,
  error,
}: {
  members: MemberDto[];
  /** Changes when a city is chosen, which shows its members straight away. Zero until then. */
  suggest: number;
  showCity: boolean;
  value: string;
  onChange: (name: string) => void;
  onPick: (member: MemberDto) => void;
  error?: string | undefined;
}) {
  const listId = useId();
  const box = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState(false);
  const [active, setActive] = useState(-1);

  useEffect(() => {
    setTyped(false);
    setActive(-1);
    setOpen(suggest > 0);
  }, [suggest]);

  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);

  const term = typed ? value.trim().toLocaleLowerCase() : "";
  // With every city showing, wait for a letter instead of listing everyone.
  const matches = showCity && !term ? [] : members.filter((member) => member.name.toLocaleLowerCase().includes(term));
  const shown = open && matches.length > 0;

  useEffect(() => {
    if (shown && active >= 0) document.getElementById(`${listId}-${active}`)?.scrollIntoView?.({ block: "nearest" });
  }, [shown, active, listId]);

  const pick = (member: MemberDto) => {
    onPick(member);
    setTyped(false);
    setActive(-1);
    setOpen(false);
  };

  return (
    <div
      ref={box}
      className="relative"
      onBlur={(event) => {
        if (event.relatedTarget && !box.current?.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <Field label="Received from" hindi="किनसे प्राप्त" error={error}>
        {(id, describedBy) => (
          <input
            id={id}
            name="receivedFrom"
            role="combobox"
            aria-expanded={shown}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={shown && active >= 0 ? `${listId}-${active}` : undefined}
            aria-invalid={Boolean(error)}
            aria-describedby={describedBy}
            autoComplete="off"
            maxLength={80}
            value={value}
            className={controlClass(Boolean(error))}
            onClick={() => setOpen(true)}
            onChange={(event) => {
              onChange(event.target.value);
              setTyped(true);
              setActive(-1);
              setOpen(true);
            }}
            onKeyDown={(event) => {
              const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
              if (step) {
                event.preventDefault();
                setOpen(true);
                if (matches.length) setActive(active < 0 && step < 0 ? matches.length - 1 : (active + step + matches.length) % matches.length);
              } else if (event.key === "Enter" && shown && matches[active]) {
                event.preventDefault();
                pick(matches[active]);
              } else if (event.key === "Escape") setOpen(false);
            }}
          />
        )}
      </Field>
      <ul
        id={listId}
        role="listbox"
        aria-label="Members"
        hidden={!shown}
        className="absolute inset-x-0 z-10 mt-1 max-h-72 divide-y divide-line overflow-y-auto overscroll-contain rounded-lg border border-line bg-white shadow-lg"
      >
        {shown &&
          matches.map((member, index) => (
            <li
              key={member.id}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === active}
              // Keeps the cursor, and a phone's keyboard, where they are.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => pick(member)}
              className={`flex min-h-11 cursor-pointer flex-wrap items-center justify-between gap-x-3 px-3 py-2 leading-relaxed ${index === active ? "bg-brand-soft" : "hover:bg-paper"}`}
            >
              <span className="min-w-0 break-words">{member.name}</span>
              {showCity && member.city && <span className="text-sm text-muted">{member.city}</span>}
            </li>
          ))}
      </ul>
    </div>
  );
}
