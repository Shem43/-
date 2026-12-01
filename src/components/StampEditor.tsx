import { useEffect, useRef, useState } from "react";
import type { ChangeEvent, DragEvent, ReactElement, ReactNode } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist/legacy/build/pdf.mjs";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileUp,
  Share2,
  Stamp as StampIcon,
  Trash2,
} from "lucide-react";
import { PlacedStamp } from "@/components/PlacedStamp";
import { Button } from "@/components/ui/button";
import { openPdf, renderPdfPage } from "@/lib/pdf-render";
import { buildPdfFromImages } from "@/lib/pdf-export";
import { shareFile } from "@/lib/share-file";
import type { PageImage } from "@/lib/pdf-export";
import {
  createStamp,
  jpegFileName,
  pagesWithStamps,
  stampBoxOnPage,
  stampedPdfFileName,
} from "@/lib/stamp";
import type { SaveFormat, Stamp } from "@/lib/stamp";

interface StampImage {
  element: HTMLImageElement;
  url: string;
  name: string;
}

const SAVE_FORMATS: Array<{ value: SaveFormat; label: string }> = [
  { value: "pdf", label: "PDF" },
  { value: "jpeg", label: "JPEG" },
];

interface ComposedPage {
  blob: Blob;
  width: number;
  height: number;
}

interface LoadedPdf {
  document: PDFDocumentProxy;
  name: string;
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.addEventListener(
      "load",
      () => {
        resolve(image);
      },
      { once: true },
    );
    image.addEventListener(
      "error",
      () => {
        reject(new Error("image failed to load"));
      },
      { once: true },
    );
    image.src = url;
  });
}

const JPEG_QUALITY = 0.92;

function canvasToJpeg(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob === null) {
          reject(new Error("could not create JPEG"));
          return;
        }
        resolve(blob);
      },
      "image/jpeg",
      JPEG_QUALITY,
    );
  });
}

function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function isPdf(file: File): boolean {
  return file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
}

function isPng(file: File): boolean {
  return file.type === "image/png" || file.name.toLowerCase().endsWith(".png");
}

interface RangeFieldProps {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  suffix: string;
  onChange: (value: number) => void;
}

function RangeField({
  id,
  label,
  value,
  min,
  max,
  suffix,
  onChange,
}: RangeFieldProps): ReactElement {
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between text-sm">
        <label htmlFor={id} className="font-medium">
          {label}
        </label>
        <span className="tabular-nums text-muted-foreground">
          {String(Math.round(value))}
          {suffix}
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={1}
        value={Math.round(value)}
        className="w-full accent-primary"
        onChange={(event) => {
          onChange(Number(event.currentTarget.value));
        }}
      />
    </div>
  );
}

interface StepProps {
  number: string;
  title: string;
  children: ReactNode;
}

function Step({ number, title, children }: StepProps): ReactElement {
  return (
    <section className="border-t border-border py-6 first:border-t-0 first:pt-0">
      <h2 className="flex items-baseline gap-3 font-display text-lg">
        <span className="font-sans text-xs font-semibold tracking-widest text-primary">
          {number}
        </span>
        {title}
      </h2>
      <div className="mt-4 space-y-4">{children}</div>
    </section>
  );
}

export function StampEditor(): ReactElement {
  const [pdf, setPdf] = useState<LoadedPdf | null>(null);
  const [page, setPage] = useState(1);
  const [stampImage, setStampImage] = useState<StampImage | null>(null);
  const [stamps, setStamps] = useState<Array<Stamp>>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [pageReady, setPageReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [format, setFormat] = useState<SaveFormat>("pdf");
  const [readyToSend, setReadyToSend] = useState<File | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const pdfInput = useRef<HTMLInputElement>(null);
  const stampInput = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const nextId = useRef(1);

  const pdfDocument = pdf === null ? null : pdf.document;
  const pageCount = pdfDocument === null ? 0 : pdfDocument.numPages;
  const pageStamps = stamps.filter((stamp) => stamp.page === page);
  const stampedPages = pagesWithStamps(stamps);
  const allPages = Array.from({ length: pageCount }, (_, index) => index + 1);
  const selected = pageStamps.find((stamp) => stamp.id === selectedId) ?? null;

  useEffect(() => {
    let cancelled = false;
    async function draw(source: PDFDocumentProxy): Promise<void> {
      const offscreen = document.createElement("canvas");
      try {
        await renderPdfPage(source, page, offscreen);
      } catch {
        if (!cancelled) {
          setError("Не получилось показать эту страницу. Попробуйте другой файл.");
        }
        return;
      }
      const target = canvasRef.current;
      if (cancelled || target === null) {
        return;
      }
      target.width = offscreen.width;
      target.height = offscreen.height;
      const context = target.getContext("2d");
      if (context !== null) {
        context.drawImage(offscreen, 0, 0);
      }
      setPageReady(true);
    }
    if (pdfDocument !== null) {
      void draw(pdfDocument);
    }
    return (): void => {
      cancelled = true;
    };
  }, [pdfDocument, page]);

  // A file prepared for sending is out of date as soon as the document or the format changes.
  useEffect(() => {
    setReadyToSend(null);
  }, [stamps, format, page, pdfDocument, stampImage]);

  function addStamp(targetPage: number): void {
    // Each further stamp on a page lands a little up and to the left, so it never hides the last one.
    const shift = (stamps.filter((item) => item.page === targetPage).length % 8) * 0.04;
    const placed = createStamp(nextId.current, targetPage);
    const stamp = { ...placed, centerX: placed.centerX - shift, centerY: placed.centerY - shift };
    nextId.current += 1;
    setStamps((current) => [...current, stamp]);
    setSelectedId(stamp.id);
  }

  async function loadPdf(file: File): Promise<void> {
    if (!isPdf(file)) {
      setError("Заявка должна быть в формате PDF.");
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const loaded = await openPdf(file);
      setPageReady(false);
      setPdf({ document: loaded, name: file.name });
      setPage(1);
      setStamps([]);
      setSelectedId(null);
    } catch {
      setError(
        "Не получилось открыть этот PDF. Проверьте, что файл не повреждён и не защищён паролем.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function loadStamp(file: File): Promise<void> {
    if (!isPng(file)) {
      setError("Печать должна быть в формате PNG.");
      return;
    }
    setError(null);
    const url = URL.createObjectURL(file);
    try {
      const element = await loadImage(url);
      if (stampImage !== null) {
        URL.revokeObjectURL(stampImage.url);
      }
      setStampImage({ element, url, name: file.name });
    } catch {
      URL.revokeObjectURL(url);
      setError("Не получилось открыть картинку с печатью.");
    }
  }

  function handlePdfInput(event: ChangeEvent<HTMLInputElement>): void {
    const file = event.currentTarget.files?.item(0) ?? null;
    event.currentTarget.value = "";
    if (file !== null) {
      void loadPdf(file);
    }
  }

  function handleStampInput(event: ChangeEvent<HTMLInputElement>): void {
    const file = event.currentTarget.files?.item(0) ?? null;
    event.currentTarget.value = "";
    if (file !== null) {
      void loadStamp(file);
    }
  }

  function handleDrop(event: DragEvent<HTMLDivElement>): void {
    event.preventDefault();
    setDragOver(false);
    const file = event.dataTransfer.files.item(0);
    if (file === null) {
      return;
    }
    if (isPng(file)) {
      void loadStamp(file);
      return;
    }
    void loadPdf(file);
  }

  function updateStamp(id: number, patch: Partial<Stamp>): void {
    setStamps((current) =>
      current.map((stamp) => (stamp.id === id ? { ...stamp, ...patch } : stamp)),
    );
  }

  function removeStamp(id: number): void {
    setStamps((current) => current.filter((stamp) => stamp.id !== id));
    setSelectedId(null);
  }

  function goToPage(target: number): void {
    setPage(target);
    setSelectedId(null);
  }

  async function composePage(source: LoadedPdf, pageNumber: number): Promise<ComposedPage> {
    const canvas = document.createElement("canvas");
    const size = await renderPdfPage(source.document, pageNumber, canvas);
    const context = canvas.getContext("2d");
    if (context !== null && stampImage !== null) {
      const image = stampImage.element;
      const ratio = image.naturalHeight / image.naturalWidth;
      for (const stamp of stamps.filter((item) => item.page === pageNumber)) {
        const box = stampBoxOnPage(stamp, canvas.width, canvas.height, ratio);
        context.save();
        context.translate(box.centerX, box.centerY);
        context.rotate((stamp.rotation * Math.PI) / 180);
        context.globalAlpha = stamp.opacity;
        context.drawImage(image, -box.width / 2, -box.height / 2, box.width, box.height);
        context.restore();
      }
    }
    const blob = await canvasToJpeg(canvas);
    return { blob, width: size.width, height: size.height };
  }

  // One page at a time: drawing every page at once could run a long document out of memory.
  async function composePages(
    source: LoadedPdf,
    pageNumbers: Array<number>,
    index: number,
    onPage: (pageNumber: number, composed: ComposedPage) => Promise<void>,
  ): Promise<void> {
    const pageNumber = pageNumbers[index];
    if (pageNumber === undefined) {
      return;
    }
    await onPage(pageNumber, await composePage(source, pageNumber));
    await composePages(source, pageNumbers, index + 1, onPage);
  }

  async function makeJpegFile(source: LoadedPdf, pageNumber: number): Promise<File> {
    const composed = await composePage(source, pageNumber);
    return new File([composed.blob], jpegFileName(source.name, pageNumber, pageCount), {
      type: "image/jpeg",
    });
  }

  async function makePdfFile(source: LoadedPdf): Promise<File> {
    const images: Array<PageImage> = [];
    await composePages(source, allPages, 0, async (_pageNumber, composed) => {
      images.push({
        jpeg: await composed.blob.arrayBuffer(),
        width: composed.width,
        height: composed.height,
      });
    });
    const blob = await buildPdfFromImages(images);
    return new File([blob], stampedPdfFileName(source.name), { type: "application/pdf" });
  }

  async function saveJpeg(source: LoadedPdf, pageNumbers: Array<number>): Promise<void> {
    await composePages(source, pageNumbers, 0, (pageNumber, composed) => {
      downloadBlob(composed.blob, jpegFileName(source.name, pageNumber, pageCount));
      return Promise.resolve();
    });
  }

  async function savePdf(source: LoadedPdf): Promise<void> {
    const file = await makePdfFile(source);
    downloadBlob(file, file.name);
  }

  async function handOver(file: File): Promise<void> {
    const outcome = await shareFile(file);
    if (outcome === "needs-tap") {
      setReadyToSend(file);
      return;
    }
    setReadyToSend(null);
    if (outcome === "unsupported") {
      downloadBlob(file, file.name);
      setNotice(
        "Этот браузер не умеет передавать файлы в другие приложения. Файл сохранён на устройство — прикрепите его к письму или сообщению.",
      );
    }
  }

  async function sendDocument(source: LoadedPdf): Promise<void> {
    const file = format === "pdf" ? await makePdfFile(source) : await makeJpegFile(source, page);
    await handOver(file);
  }

  async function save(job: (source: LoadedPdf) => Promise<void>): Promise<void> {
    if (pdf === null) {
      return;
    }
    setError(null);
    setNotice(null);
    setReadyToSend(null);
    setBusy(true);
    try {
      await job(pdf);
    } catch {
      setError("Не получилось подготовить документ. Попробуйте ещё раз.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[20rem_minmax(0,1fr)] lg:gap-10">
      <input
        ref={pdfInput}
        type="file"
        accept="application/pdf,.pdf"
        aria-label="Файл заявки в формате PDF"
        className="sr-only"
        onChange={handlePdfInput}
      />
      <input
        ref={stampInput}
        type="file"
        accept="image/png,.png"
        aria-label="Файл печати в формате PNG"
        className="sr-only"
        onChange={handleStampInput}
      />

      <aside className="lg:sticky lg:top-8 lg:self-start">
        <Step number="01" title="Заявка">
          <Button
            variant={pdf === null ? "default" : "outline"}
            className="w-full"
            disabled={busy}
            onClick={() => {
              pdfInput.current?.click();
            }}
          >
            <FileUp aria-hidden="true" />
            {pdf === null ? "Загрузить PDF" : "Заменить PDF"}
          </Button>
          {pdf === null ? (
            <p className="text-sm text-muted-foreground">
              Файл остаётся на вашем устройстве и никуда не отправляется.
            </p>
          ) : (
            <p className="truncate text-sm text-muted-foreground" title={pdf.name}>
              {pdf.name}
            </p>
          )}
        </Step>

        <Step number="02" title="Печать">
          <Button
            variant={stampImage === null && pdf !== null ? "default" : "outline"}
            className="w-full"
            onClick={() => {
              stampInput.current?.click();
            }}
          >
            <FileUp aria-hidden="true" />
            {stampImage === null ? "Загрузить печать PNG" : "Заменить печать"}
          </Button>
          {stampImage === null ? (
            <p className="text-sm text-muted-foreground">
              Лучше всего подходит PNG с прозрачным фоном.
            </p>
          ) : (
            <div className="flex items-center gap-3">
              <img
                src={stampImage.url}
                alt=""
                className="h-12 w-12 shrink-0 rounded-md border border-border bg-card object-contain p-1"
              />
              <p className="min-w-0 truncate text-sm text-muted-foreground" title={stampImage.name}>
                {stampImage.name}
              </p>
            </div>
          )}
          {stampImage !== null && pdf !== null ? (
            <div className="space-y-2">
              <Button
                className="w-full"
                onClick={() => {
                  addStamp(page);
                }}
              >
                <StampIcon aria-hidden="true" />
                Проставить печать
              </Button>
              <p className="text-sm text-muted-foreground">
                {pageCount > 1
                  ? `Печать появится на открытой странице (${String(page)} из ${String(pageCount)}). Можно ставить сколько угодно раз.`
                  : "Можно ставить сколько угодно раз."}
              </p>
            </div>
          ) : null}
          {pageCount > 1 && stampedPages.length > 0 ? (
            <div className="space-y-2 text-sm">
              <p className="font-medium">Печати стоят на страницах:</p>
              <div className="flex flex-wrap items-center gap-2">
                {stampedPages.map((stampedPage) => (
                  <Button
                    key={stampedPage}
                    variant={stampedPage === page ? "secondary" : "outline"}
                    size="sm"
                    aria-label={`Перейти к странице ${String(stampedPage)} с печатью`}
                    onClick={() => {
                      goToPage(stampedPage);
                    }}
                  >
                    {String(stampedPage)}
                  </Button>
                ))}
              </div>
              <Button
                variant="ghost"
                size="sm"
                className="-ml-2 text-destructive hover:text-destructive"
                onClick={() => {
                  setStamps([]);
                  setSelectedId(null);
                }}
              >
                <Trash2 aria-hidden="true" />
                Убрать все печати
              </Button>
            </div>
          ) : null}
          {selected === null ? null : (
            <div className="space-y-4 rounded-lg border border-border bg-card p-4">
              <RangeField
                id="stamp-size"
                label="Размер"
                value={selected.width * 100}
                min={5}
                max={100}
                suffix="%"
                onChange={(value) => {
                  updateStamp(selected.id, { width: value / 100 });
                }}
              />
              <RangeField
                id="stamp-rotation"
                label="Поворот"
                value={selected.rotation}
                min={-180}
                max={180}
                suffix="°"
                onChange={(value) => {
                  updateStamp(selected.id, { rotation: value });
                }}
              />
              <RangeField
                id="stamp-opacity"
                label="Непрозрачность"
                value={selected.opacity * 100}
                min={20}
                max={100}
                suffix="%"
                onChange={(value) => {
                  updateStamp(selected.id, { opacity: value / 100 });
                }}
              />
              <Button
                variant="ghost"
                size="sm"
                className="-ml-2 text-destructive hover:text-destructive"
                onClick={() => {
                  removeStamp(selected.id);
                }}
              >
                <Trash2 aria-hidden="true" />
                Убрать печать
              </Button>
            </div>
          )}
        </Step>

        <Step number="03" title="Готовый документ">
          <fieldset>
            <legend className="text-sm font-medium">Формат файла</legend>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {SAVE_FORMATS.map((option) => (
                <label
                  key={option.value}
                  className="cursor-pointer rounded-md border border-border bg-card px-3 py-2 text-center text-sm font-medium transition-colors has-checked:border-primary has-checked:bg-accent has-checked:text-accent-foreground has-focus-visible:ring-2 has-focus-visible:ring-ring"
                >
                  <input
                    type="radio"
                    name="save-format"
                    value={option.value}
                    checked={format === option.value}
                    className="sr-only"
                    onChange={() => {
                      setFormat(option.value);
                    }}
                  />
                  {option.label}
                </label>
              ))}
            </div>
          </fieldset>
          {format === "pdf" ? (
            <Button
              className="w-full"
              disabled={pdf === null || busy || !pageReady}
              onClick={() => {
                void save(savePdf);
              }}
            >
              <Download aria-hidden="true" />
              Сохранить PDF
            </Button>
          ) : (
            <Button
              className="w-full"
              disabled={pdf === null || busy || !pageReady}
              onClick={() => {
                void save((source) => saveJpeg(source, [page]));
              }}
            >
              <Download aria-hidden="true" />
              {pageCount > 1 ? "Сохранить эту страницу в JPEG" : "Сохранить JPEG"}
            </Button>
          )}
          {format === "jpeg" && pageCount > 1 ? (
            <Button
              variant="outline"
              className="w-full"
              disabled={busy || !pageReady}
              onClick={() => {
                void save((source) => saveJpeg(source, allPages));
              }}
            >
              Сохранить все страницы ({String(pageCount)})
            </Button>
          ) : null}
          {format === "pdf" && pageCount > 1 ? (
            <p className="text-sm text-muted-foreground">
              Все {String(pageCount)} страницы сохранятся одним файлом.
            </p>
          ) : null}
          {readyToSend === null ? (
            <Button
              variant="outline"
              className="w-full"
              disabled={pdf === null || busy || !pageReady}
              onClick={() => {
                void save(sendDocument);
              }}
            >
              <Share2 aria-hidden="true" />
              {format === "jpeg" && pageCount > 1 ? "Отправить эту страницу" : "Отправить"}
            </Button>
          ) : (
            <Button
              className="w-full"
              onClick={() => {
                void handOver(readyToSend).catch(() => {
                  setError(
                    "Не получилось отправить файл. Попробуйте сохранить его и прикрепить вручную.",
                  );
                });
              }}
            >
              <Share2 aria-hidden="true" />
              Файл готов — отправить
            </Button>
          )}
          <p className="text-sm text-muted-foreground">
            «Отправить» открывает меню «Поделиться»: почта, WhatsApp, MAX и другие приложения на
            вашем устройстве.
          </p>
          {notice === null ? null : (
            <p role="status" className="text-sm">
              {notice}
            </p>
          )}
          {error === null ? null : (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </Step>
      </aside>

      <div
        className={`desk min-h-[28rem] rounded-xl border p-4 transition-colors sm:p-8 ${
          dragOver ? "border-primary" : "border-border"
        }`}
        onDragOver={(event) => {
          event.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => {
          setDragOver(false);
        }}
        onDrop={handleDrop}
      >
        {pdf === null ? (
          <button
            type="button"
            className="flex h-full min-h-[24rem] w-full flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed border-foreground/20 p-8 text-center transition-colors hover:border-primary hover:text-primary focus-visible:border-primary focus-visible:outline-hidden"
            onClick={() => {
              pdfInput.current?.click();
            }}
          >
            <FileUp aria-hidden="true" className="h-8 w-8" />
            <span className="font-display text-xl">
              {busy ? "Открываю документ…" : "Перетащите сюда заявку в PDF"}
            </span>
            <span className="text-sm text-muted-foreground">или нажмите, чтобы выбрать файл</span>
          </button>
        ) : (
          <div className="mx-auto max-w-3xl">
            {pageCount > 1 ? (
              <div className="mb-4 flex items-center justify-center gap-3 text-sm">
                <Button
                  variant="outline"
                  size="icon"
                  aria-label="Предыдущая страница"
                  disabled={page <= 1}
                  onClick={() => {
                    goToPage(page - 1);
                  }}
                >
                  <ChevronLeft aria-hidden="true" />
                </Button>
                <span className="tabular-nums">
                  Страница {String(page)} из {String(pageCount)}
                </span>
                <Button
                  variant="outline"
                  size="icon"
                  aria-label="Следующая страница"
                  disabled={page >= pageCount}
                  onClick={() => {
                    goToPage(page + 1);
                  }}
                >
                  <ChevronRight aria-hidden="true" />
                </Button>
              </div>
            ) : null}
            <div ref={pageRef} className="paper relative overflow-hidden bg-white">
              <canvas
                ref={canvasRef}
                role="img"
                aria-label={`Страница ${String(page)} заявки`}
                className={`block h-auto w-full ${pageReady ? "" : "opacity-0"}`}
                onPointerDown={() => {
                  setSelectedId(null);
                }}
              />
              {stampImage !== null && pageReady
                ? pageStamps.map((stamp, index) => (
                    <PlacedStamp
                      key={stamp.id}
                      stamp={stamp}
                      label={`Печать ${String(index + 1)}`}
                      imageUrl={stampImage.url}
                      aspect={stampImage.element.naturalWidth / stampImage.element.naturalHeight}
                      selected={stamp.id === selectedId}
                      pageRef={pageRef}
                      onSelect={() => {
                        setSelectedId(stamp.id);
                      }}
                      onChange={(patch) => {
                        updateStamp(stamp.id, patch);
                      }}
                      onRemove={() => {
                        removeStamp(stamp.id);
                      }}
                    />
                  ))
                : null}
            </div>
            <p className="mt-4 text-center text-sm text-muted-foreground">
              {stampImage === null
                ? "Теперь загрузите печать."
                : pageStamps.length === 0
                  ? "На этой странице печати нет. Нажмите «Проставить печать», чтобы поставить её сюда."
                  : "Перетащите печать на нужное место. Потяните за синий кружок, чтобы изменить размер."}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
