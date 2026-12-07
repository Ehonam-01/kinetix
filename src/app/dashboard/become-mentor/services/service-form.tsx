"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ImagePlus, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ServiceThumbnail } from "@/components/mentor/service-thumbnail";
import { resizeImageForUpload } from "@/lib/resize-image";
import { MENTOR_SERVICE_MAX_OPTIONS } from "@/schemas/mentor-service";
import {
  saveMentorServiceAction,
  uploadMentorServiceImageAction,
} from "./actions";

// A thumbnail never needs more: it is shown at most ~720 px wide.
const THUMBNAIL_MAX_SIDE = 1200;

type OptionDraft = { name: string; price: string; description: string };

export type ServiceFormValues = {
  title: string;
  category: string;
  description: string;
  thumbnailUrl: string | null;
  options: { name: string; price: number; description: string | null }[];
};

const textareaClass =
  "border-input focus-visible:border-ring focus-visible:ring-ring/50 w-full rounded-lg border bg-transparent px-2.5 py-2 text-sm shadow-xs outline-none focus-visible:ring-3";

export function ServiceForm({
  serviceId,
  initial,
  isPublished,
}: {
  serviceId: string | null;
  initial: ServiceFormValues;
  isPublished: boolean;
}) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState(initial.title);
  const [category, setCategory] = useState(initial.category);
  const [description, setDescription] = useState(initial.description);
  const [thumbnailUrl, setThumbnailUrl] = useState(initial.thumbnailUrl);
  const [options, setOptions] = useState<OptionDraft[]>(
    initial.options.length > 0
      ? initial.options.map((o) => ({
          name: o.name,
          price: String(o.price),
          description: o.description ?? "",
        }))
      : [{ name: "", price: "", description: "" }],
  );
  const [error, setError] = useState<string | null>(null);
  const [uploading, startUpload] = useTransition();
  const [saving, startSave] = useTransition();

  function updateOption(index: number, patch: Partial<OptionDraft>) {
    setOptions((list) =>
      list.map((o, i) => (i === index ? { ...o, ...patch } : o)),
    );
  }

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError(null);
    startUpload(async () => {
      try {
        const upload = await resizeImageForUpload(file, THUMBNAIL_MAX_SIDE);
        const formData = new FormData();
        formData.set("file", upload);
        const result = await uploadMentorServiceImageAction(formData);
        if (result.error || !result.url) {
          setError(result.error ?? "L'envoi de l'image a échoué.");
          return;
        }
        setThumbnailUrl(result.url);
      } catch {
        setError(
          "L'envoi de l'image a échoué. Réessaie, ou choisis une image plus légère.",
        );
      }
    });
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startSave(async () => {
      const result = await saveMentorServiceAction(serviceId, {
        title,
        category,
        description,
        thumbnailUrl: thumbnailUrl ?? "",
        options: options.map((o) => ({
          name: o.name,
          price: o.price.replace(/\s/g, ""),
          description: o.description,
        })),
      });
      if (result.error) {
        setError(result.error);
        return;
      }
      router.push("/dashboard/become-mentor/services");
      router.refresh();
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="space-y-2">
        <Label>Miniature</Label>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <ServiceThumbnail
            url={thumbnailUrl}
            className="max-w-xs rounded-xl border"
          />
          <div className="space-y-1">
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={handleFile}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={uploading}
              onClick={() => fileRef.current?.click()}
            >
              <ImagePlus className="size-4" />
              {uploading
                ? "Envoi..."
                : thumbnailUrl
                  ? "Changer l'image"
                  : "Ajouter une image"}
            </Button>
            <p className="text-muted-foreground text-xs">
              Format paysage (16:9) conseillé. JPEG, PNG ou WebP, réduite
              automatiquement.
            </p>
          </div>
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="service-title">Titre du service</Label>
        <Input
          id="service-title"
          value={title}
          maxLength={90}
          placeholder="Ex : Lancer ton SaaS de A à Z"
          onChange={(e) => setTitle(e.target.value)}
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="service-category">Domaine</Label>
        <Input
          id="service-category"
          value={category}
          maxLength={60}
          onChange={(e) => setCategory(e.target.value)}
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="service-description">Description du service</Label>
        <textarea
          id="service-description"
          value={description}
          maxLength={3000}
          rows={8}
          placeholder="À qui s'adresse ce service, ce que tu fais concrètement, comment se passent les séances, ce que la personne obtient à la fin…"
          onChange={(e) => setDescription(e.target.value)}
          className={textareaClass}
        />
        <p className="text-muted-foreground text-right text-xs">
          {description.length} / 3 000
        </p>
      </div>

      <div className="space-y-3">
        <div>
          <Label>Formules et tarifs</Label>
          <p className="text-muted-foreground text-xs">
            De 1 à {MENTOR_SERVICE_MAX_OPTIONS} formules, par exemple « Séance
            d&apos;1 h » ou « Pack 4 séances ».
          </p>
        </div>
        {options.map((option, index) => (
          <div key={index} className="space-y-2 rounded-xl border p-3">
            <div className="flex gap-2">
              <Input
                aria-label={`Nom de la formule ${index + 1}`}
                value={option.name}
                maxLength={80}
                placeholder="Nom de la formule"
                onChange={(e) => updateOption(index, { name: e.target.value })}
              />
              <div className="relative w-36 shrink-0">
                <Input
                  aria-label={`Prix de la formule ${index + 1}`}
                  value={option.price}
                  inputMode="numeric"
                  placeholder="Prix"
                  className="pr-7"
                  onChange={(e) =>
                    updateOption(index, { price: e.target.value })
                  }
                />
                <span className="text-muted-foreground absolute top-1/2 right-2.5 -translate-y-1/2 text-sm">
                  F
                </span>
              </div>
              {options.length > 1 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Retirer cette formule"
                  onClick={() =>
                    setOptions((list) => list.filter((_, i) => i !== index))
                  }
                >
                  <Trash2 className="size-4" />
                </Button>
              )}
            </div>
            <textarea
              aria-label={`Description de la formule ${index + 1}`}
              value={option.description}
              maxLength={300}
              rows={2}
              placeholder="Ce que comprend cette formule (facultatif)"
              onChange={(e) =>
                updateOption(index, { description: e.target.value })
              }
              className={textareaClass}
            />
          </div>
        ))}
        {options.length < MENTOR_SERVICE_MAX_OPTIONS && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              setOptions((list) => [
                ...list,
                { name: "", price: "", description: "" },
              ])
            }
          >
            <Plus className="size-4" />
            Ajouter une formule
          </Button>
        )}
      </div>

      {error && <p className="text-destructive text-sm">{error}</p>}
      <div className="space-y-2">
        <Button type="submit" disabled={saving || uploading}>
          {saving ? "Envoi..." : "Envoyer pour validation"}
        </Button>
        <p className="text-muted-foreground text-xs">
          Un administrateur valide chaque service avant qu&apos;il apparaisse
          dans l&apos;annuaire.
          {isPublished &&
            " Ce service est en ligne : tes modifications le masquent jusqu'à la nouvelle validation."}
        </p>
      </div>
    </form>
  );
}
