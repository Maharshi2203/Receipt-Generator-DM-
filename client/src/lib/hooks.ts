import { useMutation } from "@tanstack/react-query";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { z } from "zod";
import { ApiError } from "../api/client";

export function useDebounced<T>(value: T, delay = 300): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return settled;
}

/** An address for showing a picture held in memory. */
export function useBlobUrl(blob: Blob | undefined): string | undefined {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!blob) return setUrl(undefined);
    const next = URL.createObjectURL(blob);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [blob]);
  return url;
}

/** Brings the first problem into view, which matters on long forms and small screens. */
export function useFocusOnError(active: unknown) {
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (active) ref.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
  }, [active]);
  return ref;
}

/** Checks a form with the same schema the server uses, then submits it. */
export function useForm<S extends z.ZodType, R>(
  schema: S,
  submit: (values: z.output<S>) => Promise<R>,
  onSuccess: (result: R) => void,
) {
  const [local, setLocal] = useState<Record<string, string>>({});
  const mutation = useMutation({ mutationFn: submit, onSuccess });
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (mutation.isPending) return;
    const result = schema.safeParse(Object.fromEntries(new FormData(event.currentTarget)));
    const errors: Record<string, string> = {};
    for (const issue of result.error?.issues ?? []) errors[issue.path.join(".")] ??= issue.message;
    setLocal(errors);
    mutation.reset();
    if (result.success) mutation.mutate(result.data);
  };
  const ref = useFocusOnError(Object.keys(local).length ? local : mutation.error);
  const remote = mutation.error instanceof ApiError ? mutation.error.fields : {};
  return { ref, onSubmit, busy: mutation.isPending, error: mutation.error, errors: { ...remote, ...local } };
}
