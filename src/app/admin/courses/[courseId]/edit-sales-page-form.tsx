"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  SALES_PAGE_LIMITS,
  listProblems,
  splitLines,
  type CourseSalesPage,
} from "@/lib/course-sales-page";
import { updateCourseSalesPageAction } from "./actions";
import { SalesListEditor } from "./sales-list-editor";

const TEXTAREA =
  "border-input focus-visible:border-ring focus-visible:ring-ring/50 dark:bg-input/30 w-full rounded-lg border bg-transparent px-2.5 py-2 text-sm outline-none focus-visible:ring-3";

export function EditSalesPageForm({
  courseId,
  current,
}: {
  courseId: string;
  current: CourseSalesPage;
}) {
  const [videoUrl, setVideoUrl] = useState(current.previewVideoUrl ?? "");
  const [outcomes, setOutcomes] = useState(current.learningOutcomes.join("\n"));
  const [audience, setAudience] = useState(current.targetAudience.join("\n"));
  const [faq, setFaq] = useState(current.faq);
  const [salesTitle, setSalesTitle] = useState(current.salesTitle ?? "");
  const [salesHook, setSalesHook] = useState(current.salesHook ?? "");
  const [buyButtonLabel, setBuyButtonLabel] = useState(
    current.buyButtonLabel ?? "",
  );
  const [timeCommitment, setTimeCommitment] = useState(
    current.timeCommitment ?? "",
  );
  const [painPoints, setPainPoints] = useState(
    current.painPoints.map((text) => ({ text })),
  );
  const [beforeAfter, setBeforeAfter] = useState(current.beforeAfter);
  const [timeline, setTimeline] = useState(current.timeline);
  const [includedItems, setIncludedItems] = useState(
    current.includedItems.map((text) => ({ text })),
  );
  const [importantNote, setImportantNote] = useState(
    current.importantNote ?? "",
  );
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();
  // Shown while typing, so a line that is too long is found before saving.
  const outcomeProblems = listProblems(
    splitLines(outcomes),
    SALES_PAGE_LIMITS.outcomes,
    "Ce que tu vas apprendre",
  );
  const audienceProblems = listProblems(
    splitLines(audience),
    SALES_PAGE_LIMITS.audience,
    "Pour qui ?",
  );

  function handleSave() {
    setError(null);
    setSaved(false);
    startTransition(async () => {
      const result = await updateCourseSalesPageAction(courseId, {
        previewVideoUrl: videoUrl.trim() || null,
        learningOutcomes: splitLines(outcomes),
        targetAudience: splitLines(audience),
        faq,
        salesTitle: salesTitle.trim() || null,
        salesHook: salesHook.trim() || null,
        buyButtonLabel: buyButtonLabel.trim() || null,
        timeCommitment: timeCommitment.trim() || null,
        painPoints: painPoints.map((row) => row.text),
        beforeAfter,
        timeline,
        includedItems: includedItems.map((row) => row.text),
        importantNote: importantNote.trim() || null,
      });
      if (result.error) setError(result.error);
      else setSaved(true);
    });
  }

  return (
    <div className="max-w-2xl space-y-6">
      <p className="text-muted-foreground text-xs">
        Tous les champs sont facultatifs : un champ vide n&apos;apparaît pas sur
        la page. Tant qu&apos;aucun des nouveaux champs (titre de vente,
        accroche, bouton, temps, problèmes, avant / après, étapes, ce que tu
        reçois, note, témoignages) n&apos;est rempli, la page garde
        l&apos;affichage habituel.
      </p>

      <div className="space-y-2">
        <Label htmlFor="sales-title">Titre de vente</Label>
        <Input
          id="sales-title"
          value={salesTitle}
          maxLength={SALES_PAGE_LIMITS.salesTitle}
          onChange={(e) => setSalesTitle(e.target.value)}
        />
        <p className="text-muted-foreground text-xs">
          Le grand titre de la page. Vide : le titre de la formation. Le nom de
          la formation reste affiché au-dessus.
        </p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="sales-hook">Phrase d&apos;accroche</Label>
        <textarea
          id="sales-hook"
          rows={2}
          value={salesHook}
          maxLength={SALES_PAGE_LIMITS.salesHook}
          onChange={(e) => setSalesHook(e.target.value)}
          className={TEXTAREA}
        />
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="buy-button-label">Texte du bouton d&apos;achat</Label>
          <Input
            id="buy-button-label"
            value={buyButtonLabel}
            maxLength={SALES_PAGE_LIMITS.buyButtonLabel}
            onChange={(e) => setBuyButtonLabel(e.target.value)}
          />
          <p className="text-muted-foreground text-xs">
            {buyButtonLabel.trim().length}/{SALES_PAGE_LIMITS.buyButtonLabel}{" "}
            caractères. Vide : le texte habituel.
          </p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="time-commitment">Temps demandé</Label>
          <Input
            id="time-commitment"
            value={timeCommitment}
            maxLength={SALES_PAGE_LIMITS.timeCommitment}
            onChange={(e) => setTimeCommitment(e.target.value)}
          />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="preview-video">
          Vidéo d&apos;aperçu (lien YouTube)
        </Label>
        <Input
          id="preview-video"
          value={videoUrl}
          onChange={(e) => setVideoUrl(e.target.value)}
          placeholder="https://youtu.be/..."
        />
        <p className="text-muted-foreground text-xs">
          La miniature s&apos;affiche avec un bouton lecture ; la vidéo démarre
          au clic, sans les bandeaux YouTube. Une vidéo non répertoriée
          convient.
        </p>
      </div>

      <SalesListEditor
        title="Problèmes"
        hint="Une situation par ligne."
        fields={[{ key: "text", label: "Problème" }]}
        rows={painPoints}
        onChange={setPainPoints}
        max={SALES_PAGE_LIMITS.painPoints}
        addLabel="Ajouter un problème"
        rowLabel="problème"
      />

      <SalesListEditor
        title="Avant / Après"
        fields={[
          { key: "before", label: "Avant" },
          { key: "after", label: "Après" },
        ]}
        rows={beforeAfter}
        onChange={setBeforeAfter}
        max={SALES_PAGE_LIMITS.beforeAfter}
        addLabel="Ajouter une paire"
        rowLabel="paire"
      />

      <div className="space-y-2">
        <Label htmlFor="learning-outcomes">
          Ce que tu vas apprendre (une ligne par point,{" "}
          {SALES_PAGE_LIMITS.outcomes} au plus)
        </Label>
        <textarea
          id="learning-outcomes"
          rows={5}
          value={outcomes}
          onChange={(e) => setOutcomes(e.target.value)}
          placeholder={
            "Écrire un prompt qui donne une vidéo réaliste\nCréer une publicité pour ton produit"
          }
          className={TEXTAREA}
        />
        <LineProblems problems={outcomeProblems} />
      </div>

      <div className="space-y-2">
        <Label htmlFor="target-audience">
          Pour qui ? (une ligne par profil, {SALES_PAGE_LIMITS.audience} au
          plus)
        </Label>
        <textarea
          id="target-audience"
          rows={3}
          value={audience}
          onChange={(e) => setAudience(e.target.value)}
          placeholder={
            "Les créateurs de contenu qui veulent publier plus vite\nLes commerçants qui veulent des publicités sans tournage"
          }
          className={TEXTAREA}
        />
        <LineProblems problems={audienceProblems} />
      </div>

      <SalesListEditor
        title="Étapes dans le temps"
        hint="Affichées avant le programme."
        fields={[
          { key: "moment", label: "Moment" },
          { key: "result", label: "Résultat" },
        ]}
        rows={timeline}
        onChange={setTimeline}
        max={SALES_PAGE_LIMITS.timeline}
        addLabel="Ajouter une étape"
        rowLabel="étape"
      />

      <SalesListEditor
        title="Ce que tu reçois"
        hint="Affiché avec le prix et le bouton d'achat."
        fields={[{ key: "text", label: "Élément" }]}
        rows={includedItems}
        onChange={setIncludedItems}
        max={SALES_PAGE_LIMITS.includedItems}
        addLabel="Ajouter un élément"
        rowLabel="élément"
      />

      <SalesListEditor
        title="Questions fréquentes"
        hint="L'accès à vie, le paiement Mobile Money et la politique de remboursement sont déjà rappelés sur la page : inutile de les répéter ici."
        fields={[
          { key: "question", label: "Question" },
          { key: "answer", label: "Réponse", multiline: true },
        ]}
        rows={faq}
        onChange={setFaq}
        max={SALES_PAGE_LIMITS.faq}
        addLabel="Ajouter une question"
        rowLabel="question"
      />

      <div className="space-y-2">
        <Label htmlFor="important-note">Note importante</Label>
        <textarea
          id="important-note"
          rows={4}
          value={importantNote}
          maxLength={SALES_PAGE_LIMITS.importantNote}
          onChange={(e) => setImportantNote(e.target.value)}
          className={TEXTAREA}
        />
        <p className="text-muted-foreground text-xs">
          Affichée après les questions fréquentes.
        </p>
      </div>

      {error && <p className="text-destructive text-sm">{error}</p>}
      {saved && <p className="text-sm text-green-600">Enregistré.</p>}
      <Button
        size="sm"
        variant="outline"
        disabled={pending}
        onClick={handleSave}
      >
        {pending ? "Enregistrement..." : "Enregistrer"}
      </Button>
    </div>
  );
}

function LineProblems({ problems }: { problems: string[] }) {
  if (problems.length === 0) return null;
  return (
    <ul className="text-destructive space-y-1 text-xs">
      {problems.map((problem) => (
        <li key={problem}>{problem}</li>
      ))}
    </ul>
  );
}
