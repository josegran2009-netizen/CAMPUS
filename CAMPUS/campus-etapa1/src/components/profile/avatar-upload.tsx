"use client";

import { useRef, useState, useTransition } from "react";
import { Camera, Loader2, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { updateAvatar } from "@/app/(app)/perfil/actions";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";

const MAX_BYTES = 2 * 1024 * 1024;
const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

/** Reduce la imagen a 512 px (cuadrada) antes de subirla. */
async function resize(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const size = Math.min(bitmap.width, bitmap.height);
  const target = Math.min(512, size);
  const canvas = document.createElement("canvas");
  canvas.width = target;
  canvas.height = target;
  const ctx = canvas.getContext("2d");
  if (!ctx) return file;
  ctx.drawImage(bitmap, (bitmap.width - size) / 2, (bitmap.height - size) / 2, size, size, 0, 0, target, target);
  return await new Promise<Blob>((resolve) => canvas.toBlob((b) => resolve(b ?? file), "image/webp", 0.88));
}

export function AvatarUpload({ userId, name, url }: { userId: string; name: string; url: string | null }) {
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState(url);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function pick(file: File | undefined) {
    if (!file) return;
    setError(null);
    if (!TYPES[file.type]) return setError("Usa una imagen JPG, PNG o WebP.");
    if (file.size > 10 * MAX_BYTES) return setError("La imagen es demasiado grande.");
    start(async () => {
      try {
        const blob = await resize(file);
        if (blob.size > MAX_BYTES) return setError("La imagen debe pesar menos de 2 MB.");
        const supabase = createClient();
        const path = `${userId}/${Date.now()}.webp`;
        const { error: upErr } = await supabase.storage.from("avatars").upload(path, blob, { contentType: "image/webp", upsert: false });
        if (upErr) return setError("No se pudo subir la imagen. Intenta de nuevo.");
        const { data } = supabase.storage.from("avatars").getPublicUrl(path);
        const res = await updateAvatar(data.publicUrl);
        if (res.error) return setError(res.error);
        // Limpia fotos anteriores de la carpeta propia.
        const { data: files } = await supabase.storage.from("avatars").list(userId);
        const old = (files ?? []).map((f) => `${userId}/${f.name}`).filter((p) => p !== path);
        if (old.length) await supabase.storage.from("avatars").remove(old);
        setPreview(data.publicUrl);
      } catch {
        setError("No se pudo procesar la imagen.");
      } finally {
        if (input.current) input.current.value = "";
      }
    });
  }

  function remove() {
    setError(null);
    start(async () => {
      const res = await updateAvatar(null);
      if (res.error) return setError(res.error);
      const supabase = createClient();
      const { data: files } = await supabase.storage.from("avatars").list(userId);
      if (files?.length) await supabase.storage.from("avatars").remove(files.map((f) => `${userId}/${f.name}`));
      setPreview(null);
    });
  }

  return (
    <div className="flex items-center gap-4">
      <button type="button" onClick={() => input.current?.click()} className="group relative rounded-full" aria-label="Cambiar foto de perfil" disabled={pending}>
        <Avatar name={name} src={preview} size={80} />
        <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/50 opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
          {pending ? <Loader2 className="size-5 animate-spin" /> : <Camera className="size-5" />}
        </span>
      </button>
      <div className="flex flex-col gap-1.5">
        <div className="flex gap-2">
          <Button size="sm" variant="secondary" onClick={() => input.current?.click()} disabled={pending}>
            {pending ? <Loader2 className="size-4 animate-spin" /> : <Camera className="size-4" />} {preview ? "Cambiar foto" : "Subir foto"}
          </Button>
          {preview && (
            <Button size="sm" variant="ghost" onClick={remove} disabled={pending} aria-label="Quitar foto">
              <Trash2 className="size-4" />
            </Button>
          )}
        </div>
        <p className="text-[12px] text-subtle">JPG, PNG o WebP · máx. 2 MB</p>
        {error && <p className="text-[13px] text-danger" role="alert">{error}</p>}
      </div>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
    </div>
  );
}
