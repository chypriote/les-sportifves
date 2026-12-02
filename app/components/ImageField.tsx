import { useRef, useState, type ClipboardEvent, type DragEvent } from "react";
import { useT } from "../i18n";

// One picture: a file chosen, dropped or pasted, or the address of a picture. The server reads `name` (file) and `${name}Url`.
export function ImageField({ name }: { name: string }) {
  const t = useT();
  const input = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [over, setOver] = useState(false);

  function take(files: FileList | null | undefined) {
    const file = files?.[0];
    if (!file || !input.current) return;
    const transfer = new DataTransfer();
    transfer.items.add(file);
    input.current.files = transfer.files;
    setFileName(file.name);
  }

  function drop(event: DragEvent) {
    event.preventDefault();
    setOver(false);
    take(event.dataTransfer.files);
  }

  function paste(event: ClipboardEvent) {
    if (event.clipboardData.files.length > 0) {
      event.preventDefault();
      take(event.clipboardData.files);
    }
  }

  return (
    <div className="image-field">
      <div
        className={over ? "image-drop over" : "image-drop"}
        tabIndex={0}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={drop}
        onPaste={paste}
      >
        {fileName ?? t("admin.image.drop")}
        <input ref={input} type="file" name={name} accept="image/*" onChange={(e) => setFileName(e.target.files?.[0]?.name ?? null)} />
      </div>
      <label>
        {t("admin.image.url")}
        <br />
        <input type="url" name={`${name}Url`} placeholder="https://" />
      </label>
    </div>
  );
}
