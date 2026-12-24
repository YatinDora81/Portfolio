import { prisma } from "../src/index";
import { assertSafeDatabase } from "./assert-safe-db";

assertSafeDatabase("e2e-publish-public");

const publishedAt = new Date("2020-01-01T00:00:00.000Z");

const projects = await prisma.project.findMany({
  orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
  select: { id: true },
  take: 2,
});
if (projects.length < 2) {
  throw new Error(`e2e-publish-public: need at least 2 projects, found ${projects.length}`);
}

const blogs = await prisma.blog.findMany({
  orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
  select: { id: true },
  take: 1,
});
if (blogs.length < 1) {
  throw new Error("e2e-publish-public: need at least 1 blog");
}

await prisma.project.updateMany({
  where: { id: { in: projects.map((row) => row.id) } },
  data: { status: "PUBLISHED", publishedAt },
});
await prisma.blog.updateMany({
  where: { id: { in: blogs.map((row) => row.id) } },
  data: { status: "PUBLISHED", publishedAt },
});

// Homepage prerender refreshes GitHub in after() when the cache is missing or stale.
// That fetch targets NEXT_PUBLIC_SITE_URL, which is not listening during `next build`.
const github = await prisma.socialLink.findFirst({
  where: { iconKey: "github" },
  select: { href: true },
});
const handle = github?.href.match(/github\.com\/([^/?#]+)/i)?.[1];
if (handle) {
  const year = new Date().getUTCFullYear();
  const fetchedAt = new Date();
  await prisma.githubProfile.upsert({
    where: { handle },
    update: { fetchedAt, total: 0 },
    create: { handle, fetchedAt, total: 0 },
  });
  for (const y of [year - 1, year]) {
    const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
    const days = "0".repeat(leap ? 366 : 365);
    await prisma.githubYear.upsert({
      where: { handle_year: { handle, year: y } },
      update: { days, spikes: "" },
      create: { handle, year: y, days, spikes: "" },
    });
  }
}

console.log(
  `e2e-publish-public: published ${projects.length} project(s) and ${blogs.length} blog(s)`,
);

await prisma.$disconnect();
