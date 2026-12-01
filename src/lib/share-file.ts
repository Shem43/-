export type ShareOutcome = "shared" | "cancelled" | "needs-tap" | "unsupported";

function canShareFile(file: File): boolean {
  return "share" in navigator && "canShare" in navigator && navigator.canShare({ files: [file] });
}

// Hands the file to the device's own "Share" menu (mail, messengers, ...). The file goes
// straight from the browser to the app the user picks; it never passes through a server.
export async function shareFile(file: File): Promise<ShareOutcome> {
  if (!canShareFile(file)) {
    return "unsupported";
  }
  try {
    await navigator.share({ files: [file], title: file.name });
    return "shared";
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      return "cancelled";
    }
    // Preparing the file can outlast the tap that started it; the browser then wants a new tap.
    if (error instanceof DOMException && error.name === "NotAllowedError") {
      return "needs-tap";
    }
    throw error;
  }
}
