import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { ApiError, api } from "../api/client";
import { useSignedIn } from "../auth/session";
import { useBlobUrl } from "../lib/hooks";
import { canOpenCamera, shrinkPhoto } from "../lib/photo";
import { Icon } from "./Icon";
import { Button, Dialog, ErrorState, Hindi, Loading } from "./ui";

const photoKey = (me: string, id: string | null) => ["slip-photo", me, id];

function useSlipPhoto(id: string | null) {
  const { user: me } = useSignedIn();
  const photo = useQuery({
    queryKey: photoKey(me.id, id),
    queryFn: () => api.blob(`/receipts/slip-photos/${id}`),
    enabled: id !== null,
    staleTime: Infinity,
  });
  return { ...photo, url: useBlobUrl(photo.data) };
}

/** Takes a photo of the payment slip with the camera. Photos from the gallery are not accepted. */
export function SlipPhotoField({
  value,
  error,
  onChange,
  onBusy,
}: {
  value: string | null;
  error?: string | undefined;
  onChange: (id: string | null) => void;
  onBusy: (busy: boolean) => void;
}) {
  const { user: me } = useSignedIn();
  const client = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const openedAt = useRef(0);
  const [old, setOld] = useState(false);
  const { url } = useSlipPhoto(value);
  const upload = useMutation({
    mutationFn: async (file: File) => {
      const photo = await shrinkPhoto(file);
      const { id } = await api.post<{ id: string }>("/receipts/slip-photos", photo);
      client.setQueryData(photoKey(me.id, id), photo);
      return id;
    },
    onMutate: () => onBusy(true),
    onSuccess: onChange,
    onSettled: () => onBusy(false),
  });
  const problem = old
    ? "Take a new photo with the camera. Gallery photos are not accepted."
    : upload.isError
      ? upload.error instanceof ApiError
        ? upload.error.message
        : "The photo could not be read. Please take it again."
      : error;

  return (
    <div role="group" aria-label="Payment slip photo">
      <p className="mb-1.5 font-semibold">
        Payment slip photo (optional) <Hindi className="text-muted">पर्ची की फोटो</Hindi>
      </p>
      <div className="flex flex-wrap items-center gap-3">
        {value && url && (
          <img src={url} alt="Payment slip" className="h-28 w-auto max-w-full rounded-lg border border-line object-contain" />
        )}
        {canOpenCamera() ? (
          <>
            <input
              ref={input}
              type="file"
              accept="image/*"
              capture="environment"
              aria-label="Slip photo from the camera"
              tabIndex={-1}
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                // Choosing again must work even when it is the same file.
                event.target.value = "";
                if (!file) return;
                // Some phones offer the gallery anyway. A photo from there is older than this tap.
                const isOld = file.lastModified < openedAt.current - 5000;
                setOld(isOld);
                if (!isOld) upload.mutate(file);
              }}
            />
            <Button
              variant="secondary"
              busy={upload.isPending}
              onClick={() => {
                openedAt.current = Date.now();
                input.current?.click();
              }}
            >
              <Icon name="camera" />
              {value ? "Take again" : "Take photo"} <Hindi>{value ? "फिर से लें" : "फोटो लें"}</Hindi>
            </Button>
          </>
        ) : (
          <p className="text-muted">Open the app on a phone to take this photo.</p>
        )}
        {value && (
          <Button
            variant="secondary"
            disabled={upload.isPending}
            onClick={() => {
              upload.reset();
              setOld(false);
              onChange(null);
            }}
          >
            Remove <Hindi>हटाएँ</Hindi>
          </Button>
        )}
      </div>
      {problem && (
        <p role="alert" className="mt-1.5 font-medium text-brand">
          {problem}
        </p>
      )}
    </div>
  );
}

/** Opens the slip's photo inside the app. */
export function SlipPhotoView({ id }: { id: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="inline-flex min-h-11 items-center font-medium text-brand underline" onClick={() => setOpen(true)}>
        View photo
      </button>
      {open && <SlipPhotoDialog id={id} onClose={() => setOpen(false)} />}
    </>
  );
}

function SlipPhotoDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const photo = useSlipPhoto(id);
  const [zoomed, setZoomed] = useState(false);
  return (
    <Dialog title="Payment slip" onClose={onClose}>
      {photo.isError ? (
        <ErrorState error={photo.error} onRetry={() => void photo.refetch()} />
      ) : !photo.url ? (
        <Loading label="Loading the photo" />
      ) : (
        <div className="space-y-3">
          <Button variant="secondary" onClick={() => setZoomed(!zoomed)}>
            <Icon name={zoomed ? "zoomOut" : "zoomIn"} />
            {zoomed ? "Zoom out" : "Zoom in"}
          </Button>
          <div className="overflow-x-auto">
            <img src={photo.url} alt="Payment slip" className={`h-auto ${zoomed ? "w-[250%] max-w-none" : "w-full"}`} />
          </div>
        </div>
      )}
    </Dialog>
  );
}
