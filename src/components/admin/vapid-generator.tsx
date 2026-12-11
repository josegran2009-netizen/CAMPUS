"use client";

import { useState } from "react";
import { Check, Copy, KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";

const b64url = (buf: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** Genera un par de llaves VAPID en el navegador. Nada se envía a ningún servidor. */
export function VapidGenerator() {
  const [keys, setKeys] = useState<{ publicKey: string; privateKey: string } | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  async function generate() {
    const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
    const pub = await crypto.subtle.exportKey("raw", pair.publicKey);
    const jwk = await crypto.subtle.exportKey("jwk", pair.privateKey);
    setKeys({ publicKey: b64url(pub), privateKey: jwk.d ?? "" });
  }

  async function copy(label: string, value: string) {
    await navigator.clipboard.writeText(value);
    setCopied(label);
    setTimeout(() => setCopied(null), 1500);
  }

  return (
    <div className="flex flex-col gap-3">
      <Button size="sm" variant="secondary" onClick={generate} className="self-start">
        <KeyRound className="size-4" /> {keys ? "Generar otras llaves" : "Generar llaves VAPID"}
      </Button>
      {keys &&
        [
          { label: "NEXT_PUBLIC_VAPID_PUBLIC_KEY", value: keys.publicKey },
          { label: "VAPID_PRIVATE_KEY", value: keys.privateKey },
        ].map((k) => (
          <div key={k.label} className="rounded-2xl bg-ink-850 p-3 ring-1 ring-inset ring-line">
            <div className="mb-1.5 flex items-center justify-between">
              <span className="font-mono text-[12px] text-brand-300">{k.label}</span>
              <button type="button" onClick={() => copy(k.label, k.value)} className="inline-flex items-center gap-1 text-[12px] text-muted hover:text-fg">
                {copied === k.label ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5" />} {copied === k.label ? "Copiado" : "Copiar"}
              </button>
            </div>
            <p className="break-all font-mono text-[12px]">{k.value}</p>
          </div>
        ))}
      {keys && <p className="text-[12px] text-warning">Guarda la llave privada sólo en Vercel. No la compartas ni la subas a GitHub.</p>}
    </div>
  );
}
