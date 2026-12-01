import { createFileRoute } from "@tanstack/react-router";
import { StampEditor } from "@/components/StampEditor";

const TITLE = "Печать на заявку — поставьте печать на PDF и сохраните в PDF или JPEG";
const DESCRIPTION =
  "Загрузите заявку в PDF, добавьте печать из PNG-файла, поставьте её в нужное место и сохраните готовый документ в PDF или JPEG.";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  return (
    <main className="mx-auto min-h-screen max-w-7xl px-4 py-8 sm:px-8 sm:py-12">
      <header className="mb-10 max-w-2xl">
        <p className="text-xs font-semibold tracking-widest text-primary uppercase">
          PDF → печать → PDF или JPEG
        </p>
        <h1 className="mt-3 font-display text-4xl leading-tight sm:text-5xl">Печать на заявку</h1>
        <p className="mt-4 text-lg text-muted-foreground">
          Загрузите заявку, поставьте печать в нужное место и сохраните готовый документ в PDF или
          JPEG.
        </p>
      </header>
      <StampEditor />
    </main>
  );
}
