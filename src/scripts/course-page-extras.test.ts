// A course's dedicated sales page extras (services/lms/course-page-extras.ts)
// against a disposable pglite database with every real migration applied
// (0099 included) and a fake storage: what the admin sets is what the page
// reads, invalid input is refused with a readable message, and non-admins
// can't write.
import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it, vi } from "vitest";
import * as schema from "@/db/schema";
import {
  createSimulationDb,
  seedBaselineParameters,
} from "./simulation-helpers";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let localDb: any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let localClient: any;

vi.mock("@/db/client", () => ({
  get db() {
    return localDb;
  },
}));
const uploads: string[] = [];
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    storage: {
      from: () => ({
        upload: async (path: string) => {
          uploads.push(path);
          return { error: null };
        },
        getPublicUrl: (path: string) => ({
          data: { publicUrl: `https://storage.test/${path}` },
        }),
      }),
    },
  }),
}));

let admin: string;
let member: string;

async function makeProfile(role: "USER" | "ADMIN") {
  const id = randomUUID();
  await localClient.query('INSERT INTO "auth"."users" (id) VALUES ($1);', [id]);
  await localDb.insert(schema.profiles).values({
    id,
    username: `u_${id.slice(0, 8)}`,
    fullName: "Profil",
    role,
    status: "ACTIVE",
  });
  return id;
}

async function makeCourse() {
  const [course] = await localDb
    .insert(schema.courses)
    .values({ title: "Un serum mental", status: "PUBLISHED" })
    .returning();
  return course.id as string;
}

const image = () =>
  new File([new Uint8Array([1, 2, 3])], "x.png", { type: "image/png" });

describe("course page extras (pglite, fake storage)", () => {
  beforeAll(async () => {
    const { client, db } = await createSimulationDb();
    localClient = client;
    localDb = db;
    await seedBaselineParameters(db);
    admin = await makeProfile("ADMIN");
    member = await makeProfile("USER");
  }, 120_000);

  it("starts empty: nothing for the page to show", async () => {
    const { getCoursePageExtras } =
      await import("@/services/lms/course-page-extras");
    const extras = await getCoursePageExtras(localDb, await makeCourse());
    expect(extras).toMatchObject({
      videoUrl: null,
      trainer: null,
      testimonials: [],
      screenshots: [],
    });
  });

  it("video: YouTube or a video file, anything else refused", async () => {
    const { getCoursePageExtras, updateCoursePageVideo } =
      await import("@/services/lms/course-page-extras");
    const courseId = await makeCourse();
    await updateCoursePageVideo(
      admin,
      courseId,
      "https://youtu.be/M7lc1UVf-VE",
    );
    expect((await getCoursePageExtras(localDb, courseId)).videoUrl).toBe(
      "https://youtu.be/M7lc1UVf-VE",
    );
    await updateCoursePageVideo(admin, courseId, "https://cdn.test/v.mp4");
    await expect(
      updateCoursePageVideo(admin, courseId, "https://example.com/page"),
    ).rejects.toThrow("Lien invalide");
    await updateCoursePageVideo(admin, courseId, "");
    expect((await getCoursePageExtras(localDb, courseId)).videoUrl).toBeNull();
  });

  it("trainer shows once named, bio split into paragraphs, photo kept", async () => {
    const {
      getCoursePageExtras,
      setCoursePageTrainerPhoto,
      updateCoursePageTrainer,
    } = await import("@/services/lms/course-page-extras");
    const courseId = await makeCourse();
    await setCoursePageTrainerPhoto(admin, courseId, image());
    expect((await getCoursePageExtras(localDb, courseId)).trainer).toBeNull();

    await updateCoursePageTrainer(admin, courseId, {
      name: "Nom Réel",
      presentation: "Une phrase.",
      bio: "Premier paragraphe.\n\nSecond paragraphe.",
      vision: "",
    });
    const { trainer } = await getCoursePageExtras(localDb, courseId);
    expect(trainer).toMatchObject({
      name: "Nom Réel",
      presentation: "Une phrase.",
      bio: ["Premier paragraphe.", "Second paragraphe."],
      vision: null,
    });
    expect(trainer!.photo).toMatch(/^https:\/\/storage\.test\/course-pages\//);

    await updateCoursePageTrainer(admin, courseId, {
      name: "",
      presentation: "",
      bio: "",
      vision: "",
    });
    expect((await getCoursePageExtras(localDb, courseId)).trainer).toBeNull();
  });

  it("testimonials and screenshots: added in order, deleted, capped", async () => {
    const {
      addCoursePageScreenshot,
      addCoursePageTestimonial,
      deleteCoursePageTestimonial,
      getCoursePageExtras,
      MAX_SCREENSHOTS,
    } = await import("@/services/lms/course-page-extras");
    const courseId = await makeCourse();
    await addCoursePageTestimonial(
      admin,
      courseId,
      {
        firstName: "Ama",
        profile: "",
        quote: "Un vrai témoignage, assez long.",
      },
      null,
    );
    await addCoursePageTestimonial(
      admin,
      courseId,
      {
        firstName: "Kofi",
        profile: "Étudiant",
        quote: "Un autre témoignage réel.",
      },
      image(),
    );
    await expect(
      addCoursePageTestimonial(
        admin,
        courseId,
        { firstName: "X", profile: "", quote: "court" },
        null,
      ),
    ).rejects.toThrow("Indique le prénom.");
    let extras = await getCoursePageExtras(localDb, courseId);
    expect(extras.testimonials.map((t) => t.firstName)).toEqual([
      "Ama",
      "Kofi",
    ]);
    expect(extras.testimonials[0].profile).toBeNull();

    await deleteCoursePageTestimonial(admin, extras.testimonials[0].id);
    for (let i = 1; i <= MAX_SCREENSHOTS; i++) {
      await addCoursePageScreenshot(admin, courseId, `Capture ${i}`, image());
    }
    await expect(
      addCoursePageScreenshot(admin, courseId, "Une de trop", image()),
    ).rejects.toThrow("au plus");
    extras = await getCoursePageExtras(localDb, courseId);
    expect(extras.testimonials.map((t) => t.firstName)).toEqual(["Kofi"]);
    expect(extras.screenshots.map((s) => s.caption)).toEqual([
      "Capture 1",
      "Capture 2",
      "Capture 3",
      "Capture 4",
    ]);
  });

  it("testimonials: edited in place, moved up and down, admins only", async () => {
    const {
      addCoursePageTestimonial,
      getCoursePageExtras,
      moveCoursePageTestimonial,
      updateCoursePageTestimonial,
    } = await import("@/services/lms/course-page-extras");
    const courseId = await makeCourse();
    for (const firstName of ["Ama", "Kofi", "Esi"]) {
      await addCoursePageTestimonial(
        admin,
        courseId,
        { firstName, profile: "", quote: `Le témoignage de ${firstName}.` },
        null,
      );
    }
    const names = async () =>
      (await getCoursePageExtras(localDb, courseId)).testimonials.map(
        (t: { firstName: string }) => t.firstName,
      );
    const [ama, kofi, esi] = (await getCoursePageExtras(localDb, courseId))
      .testimonials;

    await updateCoursePageTestimonial(admin, kofi.id, {
      firstName: "Kofi",
      profile: "Commerçant, Lomé",
      quote: "Un texte corrigé par l'admin.",
    });
    const edited = (await getCoursePageExtras(localDb, courseId))
      .testimonials[1];
    expect(edited).toMatchObject({
      firstName: "Kofi",
      profile: "Commerçant, Lomé",
      quote: "Un texte corrigé par l'admin.",
    });

    await moveCoursePageTestimonial(admin, esi.id, "up");
    expect(await names()).toEqual(["Ama", "Esi", "Kofi"]);
    await moveCoursePageTestimonial(admin, ama.id, "down");
    expect(await names()).toEqual(["Esi", "Ama", "Kofi"]);
    // Already first: nothing moves.
    await moveCoursePageTestimonial(admin, esi.id, "up");
    expect(await names()).toEqual(["Esi", "Ama", "Kofi"]);

    await expect(
      updateCoursePageTestimonial(member, ama.id, {
        firstName: "Ama",
        profile: "",
        quote: "Texte modifié par un membre.",
      }),
    ).rejects.toThrow("administrateur");
    await expect(
      moveCoursePageTestimonial(member, ama.id, "up"),
    ).rejects.toThrow("administrateur");
    await expect(
      updateCoursePageTestimonial(admin, ama.id, {
        firstName: "Ama",
        profile: "",
        quote: "court",
      }),
    ).rejects.toThrow("trop court");
  });

  it("refuses a non-admin and a non-image file", async () => {
    const { addCoursePageScreenshot, updateCoursePageVideo } =
      await import("@/services/lms/course-page-extras");
    const courseId = await makeCourse();
    await expect(updateCoursePageVideo(member, courseId, "")).rejects.toThrow(
      "administrateur",
    );
    await expect(
      addCoursePageScreenshot(
        admin,
        courseId,
        "Capture",
        new File(["<svg/>"], "x.svg", { type: "image/svg+xml" }),
      ),
    ).rejects.toThrow("Format");
  });
});
