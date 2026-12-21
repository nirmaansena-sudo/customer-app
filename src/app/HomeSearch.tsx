"use client";
import { useEffect, useRef, useState } from "react";
import { Camera, ImagePlus, Mic, Search, Square, X } from "lucide-react";
import { browserRecognizer, startVoice, type VoiceIssue } from "./voice";
import "./home-search.css";

type T = (english: string, hindi: string) => string;
type Props = {
  t: T;
  lang: string;
  query: string;
  change: (value: string) => void;
  withPhoto: boolean;
  photoError: boolean;
  onFile: (file: File) => void;
  clear: () => void;
};
const errors: Record<VoiceIssue, [string, string]> = {
  unsupported: [
    "Voice search isn't available here. Use your keyboard mic or type a product name.",
    "यहाँ वॉइस सर्च उपलब्ध नहीं है। कीबोर्ड का माइक इस्तेमाल करें या सामान का नाम लिखें।",
  ],
  permission: [
    "Allow microphone access in your browser or use your keyboard mic.",
    "ब्राउज़र में माइक की अनुमति दें या कीबोर्ड का माइक इस्तेमाल करें।",
  ],
  unavailable: [
    "Mic unavailable. Check your microphone or type a product name.",
    "माइक चालू नहीं हुआ। माइक जाँचें या सामान का नाम लिखें।",
  ],
  network: [
    "Voice search couldn't connect. Try again or type a product name.",
    "वॉइस सर्च कनेक्ट नहीं हुई। फिर से बोलें या सामान का नाम लिखें।",
  ],
  silent: [
    "I didn't catch that. Tap the mic and say the product name again.",
    "आवाज़ साफ़ नहीं मिली। माइक दबाकर फिर से सामान का नाम बोलें।",
  ],
};

function PhotoSource({
  t,
  close,
  choose,
}: {
  t: T;
  close: () => void;
  choose: (file: File) => void;
}) {
  const sheet = useRef<HTMLDialogElement>(null);
  const camera = useRef<HTMLInputElement>(null),
    gallery = useRef<HTMLInputElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [preview, showPreview] = useState(false),
    [ready, setReady] = useState(false),
    [issue, problem] = useState(false);
  const stream = useRef<MediaStream | null>(null);
  function shutdown() {
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
  }
  useEffect(() => {
    const modal = sheet.current!;
    modal.showModal();
    return () => {
      shutdown();
      modal.close();
    };
  }, []);
  useEffect(() => {
    function hide() {
      if (document.hidden && stream.current) {
        shutdown();
        showPreview(false);
        setReady(false);
      }
    }
    document.addEventListener("visibilitychange", hide);
    return () => document.removeEventListener("visibilitychange", hide);
  }, []);
  function accept(f?: File | null) {
    if (!f) return;
    shutdown();
    choose(f);
    close();
  }
  async function takePhoto() {
    // Mobile browsers can open the phone's camera directly, including its native retake controls.
    if (navigator.maxTouchPoints > 0 || !navigator.mediaDevices?.getUserMedia) {
      camera.current?.click();
      return;
    }
    problem(false);
    showPreview(true);
    setReady(false);
    try {
      const feed = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      if (!video.current || document.hidden) {
        feed.getTracks().forEach((track) => track.stop());
        showPreview(false);
        return;
      }
      stream.current = feed;
      video.current.srcObject = feed;
      await video.current.play();
    } catch {
      shutdown();
      showPreview(false);
      problem(true);
    }
  }
  function snap() {
    const el = video.current;
    if (!el?.videoWidth || !el.videoHeight) return;
    const surface = document.createElement("canvas");
    surface.width = el.videoWidth;
    surface.height = el.videoHeight;
    const ctx = surface.getContext("2d");
    if (!ctx) {
      problem(true);
      return;
    }
    ctx.drawImage(el, 0, 0);
    surface.toBlob(
      (blob) => {
        if (!sheet.current?.open) return;
        if (blob)
          accept(new File([blob], "camera.jpg", { type: "image/jpeg" }));
        else problem(true);
      },
      "image/jpeg",
      0.9,
    );
  }
  return (
    <dialog
      ref={sheet}
      aria-labelledby="photo-title"
      className="find-sheet"
      onCancel={close}
      onClick={(e) => {
        if (e.currentTarget === e.target) close();
      }}
    >
      <div>
        <div className="find-line">
          <h2 id="photo-title">{t("Search by photo", "फ़ोटो से खोजें")}</h2>
          <button
            className="find-action"
            type="button"
            onClick={close}
            aria-label={t("Close", "बंद करें")}
          >
            <X size={21} />
          </button>
        </div>
        <p>
          {t(
            "Choose a photo to see similar products. The picture stays on this device.",
            "मिलते-जुलते सामान के लिए फ़ोटो चुनें। फ़ोटो आपके डिवाइस पर ही रहेगी।",
          )}
        </p>
        <input
          hidden
          type="file"
          aria-label={t("Camera photo", "कैमरे की फ़ोटो")}
          accept="image/*"
          capture="environment"
          ref={camera}
          onChange={(e) => accept(e.target.files?.[0])}
        />
        <input
          hidden
          type="file"
          aria-label={t("Gallery photo", "गैलरी की फ़ोटो")}
          accept="image/jpeg,image/png,image/webp"
          ref={gallery}
          onChange={(e) => accept(e.target.files?.[0])}
        />
        {preview && (
          <video
            ref={video}
            muted
            playsInline
            onCanPlay={() => setReady(true)}
          />
        )}
        {issue && (
          <p className="s-error" role="alert">
            {t(
              "Camera unavailable. Check your permissions or choose a picture.",
              "कैमरा नहीं खुला। अनुमति जाँचें या गैलरी से फ़ोटो चुनें।",
            )}
          </p>
        )}
        <button
          className="btn gold"
          type="button"
          disabled={preview && !ready}
          onClick={preview ? snap : takePhoto}
        >
          <Camera size={20} />
          {preview
            ? t("Capture & search", "फ़ोटो लेकर खोजें")
            : t("Take a photo", "फ़ोटो खींचें")}
        </button>
        <button
          className="btn alt"
          type="button"
          onClick={() => gallery.current?.click()}
        >
          <ImagePlus size={20} />
          {t("Choose from gallery", "गैलरी से चुनें")}
        </button>
        <small>JPG · PNG · WebP · 15 MB</small>
      </div>
    </dialog>
  );
}

export default function HomeSearch({
  t,
  lang,
  query,
  change,
  withPhoto,
  photoError,
  onFile,
  clear,
}: Props) {
  const field = useRef<HTMLInputElement>(null);
  const cancel = useRef<(() => void) | null>(null);
  const [listening, listen] = useState(false),
    [issue, problem] = useState<VoiceIssue | null>(null),
    [picker, open] = useState(false);
  function stop() {
    cancel.current?.();
    cancel.current = null;
  }
  useEffect(() => {
    const hide = () => {
      if (document.hidden) stop();
    };
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", stop);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", stop);
      stop();
    };
  }, [lang]);
  function speak() {
    if (listening) {
      stop();
      return;
    }
    problem(null);
    const Engine = browserRecognizer();
    if (!Engine) {
      problem("unsupported");
      field.current?.focus();
      return;
    }
    field.current?.blur();
    listen(true);
    try {
      cancel.current = startVoice(Engine, {
        lang,
        update: change,
        finish: (error) => {
          cancel.current = null;
          listen(false);
          problem(error || null);
        },
      });
    } catch {
      listen(false);
      problem("unavailable");
    }
  }
  function reset() {
    stop();
    problem(null);
    clear();
  }
  const voiceLabel = listening
    ? t("Stop listening", "सुनना बंद करें")
    : t("Voice search", "बोलकर खोजें");
  const cameraLabel = t("Search by photo", "फ़ोटो से खोजें");
  const hint = withPhoto
    ? t("Filter by name", "नाम से छाँटें")
    : t("Search by name or NS code", "नाम या NS कोड से खोजें");
  return (
    <>
      <form
        className="find-box"
        role="search"
        aria-label={hint}
        onSubmit={(e) => {
          e.preventDefault();
          stop();
          if (query.trim()) field.current?.blur();
          else field.current?.focus();
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            reset();
          }
        }}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const f = e.dataTransfer.files[0];
          if (f) {
            stop();
            problem(null);
            onFile(f);
          }
        }}
      >
        <button
          type="submit"
          className="find-action find-start"
          aria-label={t("Search", "खोजें")}
        >
          <Search size={20} />
        </button>
        <input
          type="search"
          ref={field}
          autoComplete="off"
          enterKeyHint="search"
          maxLength={140}
          aria-label={hint}
          placeholder={hint}
          value={query}
          onChange={(e) => {
            stop();
            problem(null);
            change(e.target.value);
          }}
        />
        {(query || withPhoto || photoError || issue) && (
          <button
            type="button"
            className="find-action find-clear"
            aria-label={t("Clear search", "खोज हटाएँ")}
            onClick={reset}
          >
            <X size={18} />
          </button>
        )}
        <button
          type="button"
          aria-label={voiceLabel}
          title={voiceLabel}
          aria-pressed={listening}
          className="find-action find-mic"
          onClick={speak}
        >
          {listening ? (
            <Square size={16} fill="currentColor" />
          ) : (
            <Mic size={21} />
          )}
        </button>
        <button
          type="button"
          aria-label={cameraLabel}
          title={cameraLabel}
          aria-haspopup="dialog"
          className="find-action find-camera"
          onClick={() => {
            stop();
            problem(null);
            open(true);
          }}
        >
          <Camera size={22} />
        </button>
      </form>
      {listening && (
        <div className="find-listening" role="status">
          <span />
          {t("Listening · Say a product name", "सुन रहे हैं · सामान का नाम बोलें")}
        </div>
      )}
      {issue && (
        <p className="find-help" role="status">
          {t(...errors[issue])}
        </p>
      )}
      {picker && (
        <PhotoSource t={t} close={() => open(false)} choose={onFile} />
      )}
    </>
  );
}
