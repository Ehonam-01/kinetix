"use client";

import { useRef, useState, useTransition } from "react";
import {
  ArrowDown,
  ArrowUp,
  ImageIcon,
  Pencil,
  Trash2,
  UserRound,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { resizeImageForUpload } from "@/lib/resize-image";
import {
  addCoursePageScreenshotAction,
  addCoursePageTestimonialAction,
  deleteCoursePageScreenshotAction,
  deleteCoursePageTestimonialAction,
  moveCoursePageTestimonialAction,
  updateCoursePageTestimonialAction,
  setCoursePageTrainerPhotoAction,
  updateCoursePageTrainerAction,
  updateCoursePageVideoAction,
} from "./page-extras-actions";

const TEXTAREA =
  "border-input focus-visible:border-ring focus-visible:ring-ring/50 dark:bg-input/30 w-full rounded-lg border bg-transparent px-2.5 py-2 text-sm outline-none focus-visible:ring-3";
const BLOCK = "space-y-3 rounded-xl border p-4";

type Result = { error: string | null };

// One pending flag, one message, for each block.
function useRunner() {
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{
    kind: "error" | "ok";
    text: string;
  } | null>(null);
  function run(action: () => Promise<Result>, ok: string, done?: () => void) {
    setMessage(null);
    startTransition(async () => {
      let result: Result;
      try {
        result = await action();
      } catch {
        result = {
          error:
            "L'envoi a échoué. Réessaie, ou choisis une image plus légère.",
        };
      }
      if (result.error) setMessage({ kind: "error", text: result.error });
      else {
        setMessage({ kind: "ok", text: ok });
        done?.();
      }
    });
  }
  const feedback = message && (
    <p
      className={
        message.kind === "error"
          ? "text-destructive text-sm"
          : "text-sm text-green-600"
      }
    >
      {message.text}
    </p>
  );
  return { pending, run, feedback };
}

// A file input's image, shrunk like every admin upload (Server Actions
// accept 4 MB at most), wrapped in FormData under `key`.
async function imageForm(file: File, key: string, extra?: FormData) {
  const form = extra ?? new FormData();
  form.set(key, await resizeImageForUpload(file));
  return form;
}

export type PageExtrasValues = {
  videoUrl: string | null;
  trainer: {
    name: string | null;
    photoUrl: string | null;
    presentation: string | null;
    bio: string | null;
    vision: string | null;
  };
  testimonials: {
    id: string;
    firstName: string;
    profile: string | null;
    quote: string;
    photoUrl: string | null;
  }[];
  screenshots: { id: string; imageUrl: string; caption: string }[];
  maxScreenshots: number;
};

// admin → Formations → the course: what its dedicated sales page shows
// beyond the course (services/lms/course-page-extras.ts). Every block is
// hidden on the page while empty.
export function PageExtrasAdmin({
  courseId,
  values,
}: {
  courseId: string;
  values: PageExtrasValues;
}) {
  return (
    <div className="space-y-5">
      <VideoBlock courseId={courseId} current={values.videoUrl} />
      <TrainerBlock courseId={courseId} current={values.trainer} />
      <TestimonialsBlock courseId={courseId} rows={values.testimonials} />
      <ScreenshotsBlock
        courseId={courseId}
        rows={values.screenshots}
        max={values.maxScreenshots}
      />
    </div>
  );
}

function VideoBlock({
  courseId,
  current,
}: {
  courseId: string;
  current: string | null;
}) {
  const [url, setUrl] = useState(current ?? "");
  const { pending, run, feedback } = useRunner();
  return (
    <form
      className={BLOCK}
      onSubmit={(e) => {
        e.preventDefault();
        run(
          () => updateCoursePageVideoAction(courseId, url),
          url.trim() ? "Vidéo enregistrée." : "Vidéo retirée.",
        );
      }}
    >
      <div>
        <p className="font-medium">Vidéo de présentation</p>
        <p className="text-muted-foreground text-xs">
          Un lien YouTube, ou l&apos;adresse d&apos;un fichier vidéo (.mp4) en
          https. Vide : la vidéo d&apos;aperçu de la formation si elle existe,
          sinon le visuel de la formation.
        </p>
      </div>
      <Input
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        placeholder="https://youtu.be/…"
        aria-label="Lien de la vidéo de présentation"
      />
      {feedback}
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? "..." : "Enregistrer la vidéo"}
      </Button>
    </form>
  );
}

function TrainerBlock({
  courseId,
  current,
}: {
  courseId: string;
  current: PageExtrasValues["trainer"];
}) {
  const [fields, setFields] = useState({
    name: current.name ?? "",
    presentation: current.presentation ?? "",
    bio: current.bio ?? "",
    vision: current.vision ?? "",
  });
  const set = (patch: Partial<typeof fields>) =>
    setFields((f) => ({ ...f, ...patch }));
  const photoInput = useRef<HTMLInputElement>(null);
  const text = useRunner();
  const photo = useRunner();

  return (
    <div className={BLOCK}>
      <div>
        <p className="font-medium">Formateur</p>
        <p className="text-muted-foreground text-xs">
          Section « Derrière chaque transformation, il y a une décision. » :
          visible dès qu&apos;un nom est renseigné. Uniquement des informations
          réelles.
        </p>
      </div>

      <div className="flex items-center gap-4">
        <span className="bg-muted flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-full border">
          {current.photoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- Supabase Storage, no remotePatterns configured
            <img
              src={current.photoUrl}
              alt=""
              className="size-full object-cover"
            />
          ) : (
            <UserRound className="text-muted-foreground size-8" />
          )}
        </span>
        <div className="flex flex-wrap gap-2">
          <input
            ref={photoInput}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              photo.run(
                async () =>
                  setCoursePageTrainerPhotoAction(
                    courseId,
                    await imageForm(file, "photo"),
                  ),
                "Photo enregistrée.",
              );
            }}
          />
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={photo.pending}
            onClick={() => photoInput.current?.click()}
          >
            {photo.pending
              ? "Envoi..."
              : current.photoUrl
                ? "Changer la photo"
                : "Ajouter une photo"}
          </Button>
          {current.photoUrl && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={photo.pending}
              onClick={() =>
                photo.run(
                  () => setCoursePageTrainerPhotoAction(courseId, null),
                  "Photo retirée.",
                )
              }
            >
              Retirer
            </Button>
          )}
        </div>
      </div>
      {photo.feedback}

      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          text.run(
            () => updateCoursePageTrainerAction(courseId, fields),
            fields.name.trim()
              ? "Formateur enregistré."
              : "Section formateur masquée (aucun nom).",
          );
        }}
      >
        <div className="space-y-1.5">
          <Label htmlFor="trainer-name">Nom</Label>
          <Input
            id="trainer-name"
            value={fields.name}
            onChange={(e) => set({ name: e.target.value })}
            placeholder="Vide = section masquée"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="trainer-presentation">
            Présentation (une ou deux phrases)
          </Label>
          <textarea
            id="trainer-presentation"
            rows={2}
            value={fields.presentation}
            onChange={(e) => set({ presentation: e.target.value })}
            className={TEXTAREA}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="trainer-bio">
            Biographie (une ligne vide entre deux paragraphes)
          </Label>
          <textarea
            id="trainer-bio"
            rows={5}
            value={fields.bio}
            onChange={(e) => set({ bio: e.target.value })}
            className={TEXTAREA}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="trainer-vision">Vision pédagogique</Label>
          <textarea
            id="trainer-vision"
            rows={3}
            value={fields.vision}
            onChange={(e) => set({ vision: e.target.value })}
            className={TEXTAREA}
          />
        </div>
        {text.feedback}
        <Button type="submit" size="sm" disabled={text.pending}>
          {text.pending ? "..." : "Enregistrer le formateur"}
        </Button>
      </form>
    </div>
  );
}

// Also shown on its own for every other course (admin page, « Témoignages »
// card: `embedded` drops the block's own frame and title).
export function TestimonialsBlock({
  courseId,
  rows,
  embedded = false,
}: {
  courseId: string;
  rows: PageExtrasValues["testimonials"];
  embedded?: boolean;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const { pending, run, feedback } = useRunner();
  const [editingId, setEditingId] = useState<string | null>(null);
  return (
    <div className={embedded ? "space-y-3" : BLOCK}>
      {!embedded && (
        <div>
          <p className="font-medium">Témoignages</p>
          <p className="text-muted-foreground text-xs">
            Section « Ce qu&apos;en disent ceux qui ont suivi le programme. » :
            visible dès qu&apos;il y en a un. Uniquement de vrais témoignages,
            avec l&apos;accord de la personne.
          </p>
        </div>
      )}
      {rows.length > 0 && (
        <ul className="divide-y rounded-lg border">
          {rows.map((t, index) =>
            editingId === t.id ? (
              <li key={t.id} className="p-3">
                <form
                  className="space-y-3"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const form = new FormData(e.currentTarget);
                    run(
                      () =>
                        updateCoursePageTestimonialAction(courseId, t.id, {
                          firstName: String(form.get("firstName") ?? ""),
                          profile: String(form.get("profile") ?? ""),
                          quote: String(form.get("quote") ?? ""),
                        }),
                      "Témoignage modifié.",
                      () => setEditingId(null),
                    );
                  }}
                >
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Input
                      name="firstName"
                      aria-label="Prénom"
                      defaultValue={t.firstName}
                      required
                    />
                    <Input
                      name="profile"
                      aria-label="Ville ou métier"
                      placeholder="Ville ou métier"
                      defaultValue={t.profile ?? ""}
                    />
                  </div>
                  <textarea
                    name="quote"
                    aria-label="Témoignage"
                    rows={3}
                    required
                    defaultValue={t.quote}
                    className={TEXTAREA}
                  />
                  <div className="flex gap-2">
                    <Button type="submit" size="sm" disabled={pending}>
                      {pending ? "..." : "Enregistrer"}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => setEditingId(null)}
                    >
                      Annuler
                    </Button>
                  </div>
                </form>
              </li>
            ) : (
              <li key={t.id} className="flex items-start gap-3 p-3 text-sm">
                {t.photoUrl && (
                  // eslint-disable-next-line @next/next/no-img-element -- Supabase Storage
                  <img
                    src={t.photoUrl}
                    alt=""
                    className="size-9 shrink-0 rounded-full object-cover"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <p className="font-medium">
                    {t.firstName}
                    {t.profile && (
                      <span className="text-muted-foreground font-normal">
                        {" "}
                        · {t.profile}
                      </span>
                    )}
                  </p>
                  <p className="text-muted-foreground line-clamp-2">
                    {t.quote}
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap justify-end">
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    disabled={pending || index === 0}
                    aria-label={`Monter le témoignage de ${t.firstName}`}
                    onClick={() =>
                      run(
                        () =>
                          moveCoursePageTestimonialAction(courseId, t.id, "up"),
                        "Ordre modifié.",
                      )
                    }
                  >
                    <ArrowUp className="size-4" />
                  </Button>
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    disabled={pending || index === rows.length - 1}
                    aria-label={`Descendre le témoignage de ${t.firstName}`}
                    onClick={() =>
                      run(
                        () =>
                          moveCoursePageTestimonialAction(
                            courseId,
                            t.id,
                            "down",
                          ),
                        "Ordre modifié.",
                      )
                    }
                  >
                    <ArrowDown className="size-4" />
                  </Button>
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    disabled={pending}
                    aria-label={`Modifier le témoignage de ${t.firstName}`}
                    onClick={() => setEditingId(t.id)}
                  >
                    <Pencil className="size-4" />
                  </Button>
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    disabled={pending}
                    aria-label={`Supprimer le témoignage de ${t.firstName}`}
                    onClick={() => {
                      if (
                        !confirm(`Supprimer le témoignage de ${t.firstName} ?`)
                      )
                        return;
                      run(
                        () => deleteCoursePageTestimonialAction(courseId, t.id),
                        "Témoignage supprimé.",
                      );
                    }}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              </li>
            ),
          )}
        </ul>
      )}
      <form
        ref={formRef}
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          const photo = form.get("photo");
          run(
            async () => {
              if (photo instanceof File && photo.size > 0) {
                await imageForm(photo, "photo", form);
              }
              return addCoursePageTestimonialAction(courseId, form);
            },
            "Témoignage ajouté.",
            () => formRef.current?.reset(),
          );
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="testimonial-first-name">Prénom</Label>
            <Input id="testimonial-first-name" name="firstName" required />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="testimonial-profile">
              Ville ou métier (facultatif)
            </Label>
            <Input
              id="testimonial-profile"
              name="profile"
              placeholder="Étudiante, Lomé"
            />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="testimonial-quote">Témoignage</Label>
          <textarea
            id="testimonial-quote"
            name="quote"
            rows={3}
            required
            className={TEXTAREA}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="testimonial-photo">Photo (facultative)</Label>
          <input
            id="testimonial-photo"
            name="photo"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="text-sm"
          />
        </div>
        {feedback}
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "..." : "Ajouter le témoignage"}
        </Button>
      </form>
    </div>
  );
}

function ScreenshotsBlock({
  courseId,
  rows,
  max,
}: {
  courseId: string;
  rows: PageExtrasValues["screenshots"];
  max: number;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const { pending, run, feedback } = useRunner();
  return (
    <div className={BLOCK}>
      <div>
        <p className="font-medium">Captures de l&apos;espace de formation</p>
        <p className="text-muted-foreground text-xs">
          Section « Découvre ton espace d&apos;apprentissage. » : visible dès
          qu&apos;il y en a une. {max} au plus, de vraies captures, de
          préférence en paysage (vue du programme, modules, leçon, lecteur
          vidéo).
        </p>
      </div>
      {rows.length > 0 && (
        <ul className="grid gap-3 sm:grid-cols-2">
          {rows.map((s) => (
            <li key={s.id} className="overflow-hidden rounded-lg border">
              {/* eslint-disable-next-line @next/next/no-img-element -- Supabase Storage */}
              <img
                src={s.imageUrl}
                alt=""
                className="aspect-[16/10] w-full object-cover object-top"
              />
              <div className="flex items-center gap-2 p-2 text-sm">
                <span className="min-w-0 flex-1 truncate">{s.caption}</span>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={pending}
                  aria-label={`Supprimer la capture « ${s.caption} »`}
                  onClick={() => {
                    if (!confirm(`Supprimer la capture « ${s.caption} » ?`))
                      return;
                    run(
                      () => deleteCoursePageScreenshotAction(courseId, s.id),
                      "Capture supprimée.",
                    );
                  }}
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {rows.length < max ? (
        <form
          ref={formRef}
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            const image = form.get("image");
            run(
              async () => {
                if (!(image instanceof File) || image.size === 0) {
                  return { error: "Choisis une image." };
                }
                await imageForm(image, "image", form);
                return addCoursePageScreenshotAction(courseId, form);
              },
              "Capture ajoutée.",
              () => formRef.current?.reset(),
            );
          }}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="screenshot-caption">Légende</Label>
              <Input
                id="screenshot-caption"
                name="caption"
                placeholder="La liste des modules"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="screenshot-image">Image</Label>
              <input
                id="screenshot-image"
                name="image"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                required
                className="text-sm"
              />
            </div>
          </div>
          {feedback}
          <Button type="submit" size="sm" disabled={pending}>
            <ImageIcon className="size-4" />
            {pending ? "Envoi..." : "Ajouter la capture"}
          </Button>
        </form>
      ) : (
        <>
          {feedback}
          <p className="text-muted-foreground text-xs">
            {max} captures : supprime-en une pour en ajouter une autre.
          </p>
        </>
      )}
    </div>
  );
}
